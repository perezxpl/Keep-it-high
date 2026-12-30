// =========================================================================
// ARENAS/ARENA4/MORTARFX.JS - PULE VFX I SUB-POCISKI KASETOWE P-02 KOPALNIA
// Czysty modul-lisc (0 importow, 0 cykli DAG). ZERO alokacji w petli.
// Zaprojektowane pod czytelnosc z panoramy orbitalnej (zoom ~ 0.115).
// ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO EMOJIS.
// =========================================================================

export const MAX_MORTAR_BLASTS = 20;
export const MAX_MORTAR_PARTICLES = 240;
export const MAX_MORTAR_BOMBLETS = 30;
export const mortarFxStats = { clipCalls: 0 };
export const P02_CLUSTER_COUNT = 5;
export const P02_CLUSTER_DAMAGE = 34;
export const P02_CLUSTER_RADIUS = 68;
export const P02_IGNORE_OWN_DIST = 180;

let _mortarRandState = 4242;
let _mortarBlastCursor = 0;
let _mortarParticleCursor = 0;
let _mortarBombletCursor = 0;
let _p02SteamAccum = 0;
let _p02TrailAccum = 0;

export function nextMortarRand() {
  _mortarRandState = (_mortarRandState * 1664525 + 1013904223) >>> 0;
  return _mortarRandState / 4294967296;
}

export const orbitalMortarBlasts = new Array(MAX_MORTAR_BLASTS);
for (let i = 0; i < MAX_MORTAR_BLASTS; i++) {
  orbitalMortarBlasts[i] = {
    active: false,
    x: 0,
    y: 0,
    life: 0,
    maxLife: 0.62,
    radius: 210,
    isSub: false,
    nx: 0,
    ny: -1
  };
}

export const orbitalMortarParticles = new Array(MAX_MORTAR_PARTICLES);
for (let i = 0; i < MAX_MORTAR_PARTICLES; i++) {
  orbitalMortarParticles[i] = {
    active: false,
    kind: 0, // 0 = iskra/odlamek, 1 = ciezki dym wybuchu, 2 = dym/para lufy, 3 = dym smugi pocisku, 4 = zar/okruch
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 4,
    life: 0,
    maxLife: 0.5,
    color: '#fb923c',
    drag: 0.93,
    gravity: 0
  };
}

export const orbitalMortarBomblets = new Array(MAX_MORTAR_BOMBLETS);
for (let i = 0; i < MAX_MORTAR_BOMBLETS; i++) {
  orbitalMortarBomblets[i] = {
    active: false,
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    fuse: 0.4,
    maxFuse: 0.4,
    damage: P02_CLUSTER_DAMAGE,
    blastRadius: P02_CLUSTER_RADIUS,
    planetoidId: null,
    owner: null,
    ownerTeam: null,
    ownerName: 'OPERATOR',
    trailAccum: 0
  };
}

export function spawnMortarParticle(kind, x, y, vx, vy, size, maxLife, color, drag, gravity = 0) {
  const slot = orbitalMortarParticles[_mortarParticleCursor];
  _mortarParticleCursor = (_mortarParticleCursor + 1) % MAX_MORTAR_PARTICLES;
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
  slot.gravity = gravity;
}

/**
 * Ciezki wyrzut dymu prochowego, bocznych strug z 3 par szczelin hamulca
 * oraz iskier przy wystrzale mozdzierza P-02.
 */
export function spawnMortarMuzzleFx(mx, my, cosA, sinA) {
  const px = -sinA;
  const py = cosA;

  // 3 pary bocznych wyrzutow dymu/gazow z perforowanego hamulca wylotowego
  for (let pair = 0; pair < 3; pair++) {
    const slotBack = 14 + pair * 18;
    const bx = mx - cosA * slotBack;
    const by = my - sinA * slotBack;
    const scale = 1.0 - pair * 0.14;
    for (let s = -1; s <= 1; s += 2) {
      const sideSpd = (210 + nextMortarRand() * 145) * scale;
      const backSpd = -32 - nextMortarRand() * 48;
      spawnMortarParticle(
        2,
        bx + px * s * 16,
        by + py * s * 16,
        cosA * backSpd + px * s * sideSpd,
        sinA * backSpd + py * s * sideSpd,
        (16 + nextMortarRand() * 10) * scale,
        0.52 + nextMortarRand() * 0.28,
        pair === 0 ? '#57534e' : '#292524',
        0.87,
        -18
      );
      spawnMortarParticle(
        0,
        bx + px * s * 14,
        by + py * s * 14,
        cosA * (backSpd * 0.8) + px * s * (sideSpd * 1.9),
        sinA * (backSpd * 0.8) + py * s * (sideSpd * 1.9),
        3.8 + nextMortarRand() * 2.6,
        0.22 + nextMortarRand() * 0.18,
        pair === 0 ? '#fffbeb' : '#fb923c',
        0.90,
        65
      );
    }
  }

  // Osiowy oblok ciemnego dymu prochowego wyrzucany do przodu
  for (let i = 0; i < 8; i++) {
    const ang = (nextMortarRand() - 0.5) * 0.85;
    const fwd = 95 + nextMortarRand() * 185;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const dirX = cosA * c - sinA * s;
    const dirY = sinA * c + cosA * s;
    spawnMortarParticle(
      2,
      mx + dirX * 14,
      my + dirY * 14,
      dirX * fwd,
      dirY * fwd,
      18 + nextMortarRand() * 14,
      0.64 + nextMortarRand() * 0.42,
      i % 3 === 0 ? '#78716c' : (i % 3 === 1 ? '#44403c' : '#1c1917'),
      0.89,
      -20
    );
  }

  // Ciezkie zarzace iskry osiowe
  for (let i = 0; i < 8; i++) {
    const spread = (nextMortarRand() - 0.5) * 0.72;
    const spd = 290 + nextMortarRand() * 430;
    const c = Math.cos(spread);
    const s = Math.sin(spread);
    const dirX = cosA * c - sinA * s;
    const dirY = sinA * c + cosA * s;
    spawnMortarParticle(
      0,
      mx + dirX * 10,
      my + dirY * 10,
      dirX * spd,
      dirY * spd,
      4.2 + nextMortarRand() * 2.8,
      0.24 + nextMortarRand() * 0.22,
      i % 3 === 0 ? '#fffbeb' : (i % 3 === 1 ? '#fde047' : '#f97316'),
      0.92,
      90
    );
  }
}

/**
 * Gruba smuga ciemnego dymu i goracych iskier za pociskiem mozdzierzowym
 * lub ognistym sub-pociskiem kasetowym.
 */
export function spawnMortarTrail(x, y, vx, vy, isSub) {
  if (isSub) {
    spawnMortarParticle(
      4,
      x + (nextMortarRand() - 0.5) * 6,
      y + (nextMortarRand() - 0.5) * 6,
      -vx * 3 + (nextMortarRand() - 0.5) * 45,
      -vy * 3 + (nextMortarRand() - 0.5) * 45,
      4.5 + nextMortarRand() * 3.0,
      0.18 + nextMortarRand() * 0.14,
      nextMortarRand() < 0.45 ? '#fde047' : '#f97316',
      0.90,
      40
    );
    return;
  }

  _p02TrailAccum += 1;
  spawnMortarParticle(
    3,
    x + (nextMortarRand() - 0.5) * 12,
    y + (nextMortarRand() - 0.5) * 12,
    -vx * 1.8 + (nextMortarRand() - 0.5) * 32,
    -vy * 1.8 - 18 + (nextMortarRand() - 0.5) * 28,
    17 + nextMortarRand() * 11,
    0.58 + nextMortarRand() * 0.34,
    (_p02TrailAccum % 3 === 0) ? '#44403c' : ((_p02TrailAccum % 3 === 1) ? '#1c1917' : '#57534e'),
    0.94,
    -24
  );
  if ((_p02TrailAccum & 1) === 0) {
    spawnMortarParticle(
      0,
      x + (nextMortarRand() - 0.5) * 8,
      y + (nextMortarRand() - 0.5) * 8,
      -vx * 6 + (nextMortarRand() - 0.5) * 85,
      -vy * 6 + (nextMortarRand() - 0.5) * 85,
      3.8 + nextMortarRand() * 2.2,
      0.20 + nextMortarRand() * 0.14,
      nextMortarRand() < 0.4 ? '#fde047' : '#fb923c',
      0.91,
      80
    );
  }
}

/**
 * Sejsmiczna eksplozja glowna (isSub=false) lub ostra wtorna detonacja kasetowa (isSub=true).
 */
export function spawnMortarBlast(x, y, radius, isSub, nx, ny) {
  const b = orbitalMortarBlasts[_mortarBlastCursor];
  _mortarBlastCursor = (_mortarBlastCursor + 1) % MAX_MORTAR_BLASTS;
  b.active = true;
  b.x = x;
  b.y = y;
  b.life = isSub ? 0.34 : 0.62;
  b.maxLife = b.life;
  b.radius = radius || (isSub ? P02_CLUSTER_RADIUS : 210);
  b.isSub = !!isSub;
  b.nx = nx || 0;
  b.ny = (nx || ny) ? (ny || 0) : -1;

  const sparkCount = isSub ? 10 : 22;
  const smokeCount = isSub ? 5 : 14;
  const emberCount = isSub ? 4 : 8;
  const baseAngle = (!isSub && (nx !== 0 || ny !== 0)) ? Math.atan2(ny, nx) : -Math.PI * 0.5;

  for (let i = 0; i < sparkCount; i++) {
    const ang = isSub
      ? (i / sparkCount) * Math.PI * 2 + (nextMortarRand() - 0.5) * 0.5
      : baseAngle + (nextMortarRand() - 0.5) * Math.PI * 1.65;
    const spd = isSub ? (170 + nextMortarRand() * 320) : (260 + nextMortarRand() * 620);
    const col = i % 3 === 0 ? '#fffbeb' : (i % 3 === 1 ? '#fde047' : '#f97316');
    spawnMortarParticle(
      0,
      x,
      y,
      Math.cos(ang) * spd,
      Math.sin(ang) * spd,
      isSub ? (3.0 + nextMortarRand() * 2.2) : (4.8 + nextMortarRand() * 3.6),
      (isSub ? 0.18 : 0.32) + nextMortarRand() * (isSub ? 0.16 : 0.30),
      col,
      0.92,
      140
    );
  }

  for (let i = 0; i < smokeCount; i++) {
    const ang = (i / smokeCount) * Math.PI * 2 + (nextMortarRand() - 0.5) * 0.65;
    const spd = isSub ? (24 + nextMortarRand() * 65) : (42 + nextMortarRand() * 145);
    const col = i % 3 === 0 ? '#1c1917' : (i % 3 === 1 ? '#292524' : '#3f3f46');
    spawnMortarParticle(
      1,
      x + Math.cos(ang) * (isSub ? 8 : 22),
      y + Math.sin(ang) * (isSub ? 8 : 22),
      Math.cos(ang) * spd + b.nx * (isSub ? 20 : 65),
      Math.sin(ang) * spd + b.ny * (isSub ? 20 : 65) - 20,
      isSub ? (13 + nextMortarRand() * 11) : (24 + nextMortarRand() * 20),
      (isSub ? 0.50 : 0.95) + nextMortarRand() * (isSub ? 0.30 : 0.55),
      col,
      0.92,
      -26
    );
  }

  for (let i = 0; i < emberCount; i++) {
    const ang = (i / emberCount) * Math.PI * 2 + (nextMortarRand() - 0.5) * 0.7;
    const spd = isSub ? (60 + nextMortarRand() * 110) : (100 + nextMortarRand() * 220);
    spawnMortarParticle(
      4,
      x + Math.cos(ang) * (isSub ? 4 : 16),
      y + Math.sin(ang) * (isSub ? 4 : 16),
      Math.cos(ang) * spd,
      Math.sin(ang) * spd - 30,
      isSub ? (5 + nextMortarRand() * 4) : (9 + nextMortarRand() * 7),
      (isSub ? 0.24 : 0.44) + nextMortarRand() * 0.28,
      i % 2 === 0 ? '#dc2626' : '#f97316',
      0.91,
      110
    );
  }
}

/**
 * Wyrzut kasetowych sub-pociskow termobarycznych (domyslnie 5) wachlarzem od punktu trafienia.
 */
export function spawnMortarClusterBomblets(x, y, nx, ny, count, damage, radius, planetoidId, owner, ownerTeam, ownerName) {
  const n = (typeof count === 'number' && count > 0) ? count : P02_CLUSTER_COUNT;
  const dmg = (typeof damage === 'number' && damage > 0) ? damage : P02_CLUSTER_DAMAGE;
  const rad = (typeof radius === 'number' && radius > 0) ? radius : P02_CLUSTER_RADIUS;
  const hasNormal = Math.abs(nx || 0) > 0.01 || Math.abs(ny || 0) > 0.01;
  const baseAngle = hasNormal ? Math.atan2(ny, nx) : -Math.PI * 0.5;
  const fanHalf = 1.18;

  for (let i = 0; i < n; i++) {
    const slot = orbitalMortarBomblets[_mortarBombletCursor];
    _mortarBombletCursor = (_mortarBombletCursor + 1) % MAX_MORTAR_BOMBLETS;

    const frac = n > 1 ? ((i / (n - 1)) * 2 - 1) : 0;
    const ang = baseAngle + frac * fanHalf + (nextMortarRand() - 0.5) * 0.16;
    const spd = 6.0 + nextMortarRand() * 3.4;
    const fuse = 0.30 + nextMortarRand() * 0.20;
    const startX = x + (hasNormal ? nx * 12 : 0);
    const startY = y + (hasNormal ? ny * 12 : -10);

    slot.active = true;
    slot.x = startX;
    slot.y = startY;
    slot.prevX = startX;
    slot.prevY = startY;
    slot.vx = Math.cos(ang) * spd;
    slot.vy = Math.sin(ang) * spd - 1.6;
    slot.fuse = fuse;
    slot.maxFuse = fuse;
    slot.damage = dmg;
    slot.blastRadius = rad;
    slot.planetoidId = planetoidId || null;
    slot.owner = owner || null;
    slot.ownerTeam = ownerTeam || null;
    slot.ownerName = ownerName || 'OPERATOR';
    slot.trailAccum = 0;
  }
}

export function stepMortarBombletKinematics(b, safeDt, stepScale) {
  b.prevX = b.x;
  b.prevY = b.y;
  b.vy += 0.32 * stepScale;
  b.vx *= Math.pow(0.985, stepScale);
  b.x += b.vx * stepScale;
  b.y += b.vy * stepScale;
  b.fuse -= safeDt;
  b.trailAccum += safeDt;
  if (b.trailAccum >= 0.032) {
    b.trailAccum = 0;
    spawnMortarTrail(b.x, b.y, b.vx, b.vy, true);
  }
}

export function stepMortarFx(safeDt, stepScale) {
  for (let i = 0; i < MAX_MORTAR_BLASTS; i++) {
    const mb = orbitalMortarBlasts[i];
    if (!mb.active) continue;
    mb.life -= safeDt;
    if (mb.life <= 0) mb.active = false;
  }

  for (let i = 0; i < MAX_MORTAR_PARTICLES; i++) {
    const mp = orbitalMortarParticles[i];
    if (!mp.active) continue;
    mp.life -= safeDt;
    if (mp.life <= 0) { mp.active = false; continue; }
    if (mp.gravity !== 0) {
      mp.vy += mp.gravity * safeDt;
    }
    mp.x += mp.vx * safeDt;
    mp.y += mp.vy * safeDt;
    const d = Math.pow(mp.drag, stepScale);
    mp.vx *= d;
    mp.vy *= d;
  }
}

/**
 * Gestosc ciemnego dymu prochowego i zarzace iskry uciekajace z lufy P-02
 * podczas hydraulicznego powrotu oraz wolnego stygnięcia koncowki lufy.
 */
export function tickP02BarrelSteam(safeDt, p2) {
  _p02SteamAccum += safeDt;
  if (_p02SteamAccum < 0.075) return;
  _p02SteamAccum = 0;
  if (!p2 || !p2.def || !p2.def.turret || p2.def.turret.type !== 'NAPALM_MORTAR') return;
  const heat = p2.mortarHeat || 0;
  const rec = p2.mortarRecoil || 0;
  if (heat <= 0.25 && rec <= 2) return;

  const tDef = p2.def.turret;
  const mLen = (tDef.muzzleOffset && tDef.muzzleOffset.x) || tDef.barrelLen || 150;
  const ca = Math.cos(p2.turretWorldAngle);
  const sa = Math.sin(p2.turretWorldAngle);
  const mx = p2.turretX + ca * (mLen - rec);
  const my = p2.turretY + sa * (mLen - rec);

  if (nextMortarRand() < 0.35 + heat * 0.55) {
    spawnMortarParticle(
      2,
      mx - ca * (4 + nextMortarRand() * 18),
      my - sa * (4 + nextMortarRand() * 18),
      ca * (14 + rec * 1.4) + (nextMortarRand() - 0.5) * 28,
      sa * (14 + rec * 1.4) - 34 - nextMortarRand() * 22,
      11 + heat * 9,
      0.55 + nextMortarRand() * 0.35,
      rec > 8 ? '#57534e' : '#78716c',
      0.93,
      -18
    );
  }
  if (rec > 10 && nextMortarRand() < 0.65) {
    spawnMortarParticle(
      0,
      mx - ca * 10,
      my - sa * 10,
      ca * 45 + (nextMortarRand() - 0.5) * 65,
      sa * 45 + (nextMortarRand() - 0.5) * 65,
      3.4 + nextMortarRand() * 2.0,
      0.22 + nextMortarRand() * 0.16,
      '#fb923c',
      0.91,
      95
    );
  }
}

export function resetMortarFx() {
  for (let i = 0; i < MAX_MORTAR_BLASTS; i++) {
    orbitalMortarBlasts[i].active = false;
  }
  for (let i = 0; i < MAX_MORTAR_PARTICLES; i++) {
    orbitalMortarParticles[i].active = false;
  }
  for (let i = 0; i < MAX_MORTAR_BOMBLETS; i++) {
    orbitalMortarBomblets[i].active = false;
    orbitalMortarBomblets[i].owner = null;
  }
  _mortarBlastCursor = 0;
  _mortarParticleCursor = 0;
  _mortarBombletCursor = 0;
  _p02SteamAccum = 0;
  _p02TrailAccum = 0;
}

/**
 * Czysta czerwona plama pola razenia P-02 przycieta scisle do ksztaltu kolizji skal (ctx.clip()).
 * ZERO stroke(), ZERO setLineDash(), ZERO kresek/obrysow/lukow/gradientow/shadowBlur/alokacji.
 */
export function drawMortarImpactZone(ctx, impact, blastRadius, platforms, nowSec) {
  if (!ctx || !impact || !impact.active || !impact.hit) return;
  if (!Array.isArray(platforms) || platforms.length === 0) return;
  const r = (typeof blastRadius === 'number' && blastRadius > 0) ? blastRadius : 210;
  const ix = impact.x;
  const iy = impact.y;
  if (!Number.isFinite(ix) || !Number.isFinite(iy)) return;

  const boxMinX = ix - r;
  const boxMaxX = ix + r;
  const boxMinY = iy - r;
  const boxMaxY = iy + r;

  // 1. Szybki bezalokacyjny test AABB: czy ktorykolwiek wielokat skaly przecina strefe splash
  let overlapsAny = false;
  for (let i = 0; i < platforms.length; i++) {
    const plat = platforms[i];
    if (!plat || plat.isWall || plat.solid === false || !plat.isClosedPolygon) continue;
    const poly = plat.polygon;
    if (!Array.isArray(poly) || poly.length < 3) continue;
    const b = plat._polyBounds;
    if (b) {
      if (b.maxX < boxMinX || b.minX > boxMaxX || b.maxY < boxMinY || b.minY > boxMaxY) continue;
    } else if (plat.x + plat.w < boxMinX || plat.x > boxMaxX || plat.y + plat.h < boxMinY || plat.y > boxMaxY) {
      continue;
    }
    overlapsAny = true;
    break;
  }
  if (!overlapsAny) return;

  // 2. Jedna sciezka maski ze swiatowych wierzcholkow wszystkich kolidujacych skal -> ctx.clip()
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < platforms.length; i++) {
    const plat = platforms[i];
    if (!plat || plat.isWall || plat.solid === false || !plat.isClosedPolygon) continue;
    const poly = plat.polygon;
    if (!Array.isArray(poly) || poly.length < 3) continue;
    const b = plat._polyBounds;
    if (b) {
      if (b.maxX < boxMinX || b.minX > boxMaxX || b.maxY < boxMinY || b.minY > boxMaxY) continue;
    } else if (plat.x + plat.w < boxMinX || plat.x > boxMaxX || plat.y + plat.h < boxMinY || plat.y > boxMaxY) {
      continue;
    }
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let v = 1; v < poly.length; v++) {
      ctx.lineTo(poly[v].x, poly[v].y);
    }
    ctx.closePath();
  }
  if (typeof ctx.clip === 'function') { mortarFxStats.clipCalls++; ctx.clip(); }

  // 3. Czysta warstwowa czerwona plama (fill ONLY - zero stroke/obrysow/kresek/gradientow)
  const pulse = Math.sin((Number.isFinite(nowSec) ? nowSec : 0) * 6.0) * 0.06;
  ctx.fillStyle = '#dc2626';
  ctx.globalAlpha = 0.36 + pulse;
  ctx.beginPath();
  ctx.arc(ix, iy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ef4444';
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  ctx.arc(ix, iy, r * 0.58, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ff4141';
  ctx.globalAlpha = 0.58;
  ctx.beginPath();
  ctx.arc(ix, iy, r * 0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
