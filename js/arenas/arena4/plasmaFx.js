// =========================================================================
// ARENAS/ARENA4/PLASMAFX.JS - PULE VFX, MASKI SWIATLOWE I LANCA PLAZMOWA P-03
// Czysty modul-lisc (0 importow, 0 cykli DAG). ZERO alokacji w petli.
// Zaprojektowane pod czytelnosc z bliska oraz z panoramy orbitalnej (zoom ~ 0.115):
// - maskowanie wbudowanego cyjanu P-03 w IDLE (ciemna maska + ciemna czerwien standby),
// - 4-segmentowe ladowanie obu cewek od dolu do gory (0..4 s) + luki elektryczne,
// - fala energii przez poziomy pasek obudowy (4.00..4.45 s), szyny lufy (4.45..4.85 s)
//   i glowice wylotowa z kurczacymi sie pierscieniami sonicznymi (4.85..5.00 s),
// - 30-sekundowa ostra, niestabilna lanca plazmowa (poszarpane wstegi, cienki rdzen
//   tnacy, diamenty Macha, 2 luki elektryczne, stozkowy wylot, splaszczona wyrwa lawowa),
// - trwale stygnace szramy w lokalnym ukladzie planetoid (clip()), kanciaste odlamki
//   skal z rozgrzana krawedzia, szybkie smugi iskier i ciemny pyl skalny.
// ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO EMOJIS.
// =========================================================================

export const MAX_PLASMA_SPARKS = 180;
export const MAX_PLASMA_RINGS = 28;
export const MAX_PLASMA_SCORCHES = 96;
export const MAX_PLASMA_CHUNKS = 72;
export const MAX_PLASMA_SMOKE = 80;
export const plasmaFxStats = { clipCalls: 0, activeScorches: 0 };

// Prealokowane bufory wierzcholkow wstegi wiazki (ZERO alokacji w draw)
const MAX_BEAM_SAMPLES = 24;
const _beamTopX = new Float64Array(MAX_BEAM_SAMPLES + 1);
const _beamTopY = new Float64Array(MAX_BEAM_SAMPLES + 1);
const _beamBotX = new Float64Array(MAX_BEAM_SAMPLES + 1);
const _beamBotY = new Float64Array(MAX_BEAM_SAMPLES + 1);

// Dokladne lokalne wspolrzedne zmierzone na planetoid_p03.webp (1920x1920, 1:1)
// oraz turret_p03_barrel.webp (356x140, 1:1 w ukladzie scale(-1,-1) od (-285+rec, -70))
export const PLASMA_P03_LIGHT_ZONES = Object.freeze({
  // Obie pionowe cewki reaktora w lokalnym ukladzie planetoidy P-03 (4 segmenty po 17 px od dolu do gory)
  coilLeft: Object.freeze({ x: -504, yTop: 36, yBottom: 104, width: 41, height: 68, segH: 17 }),
  coilRight: Object.freeze({ x: -445, yTop: 36, yBottom: 104, width: 41, height: 68, segH: 17 }),
  // Boczne strefy odbitego cyjanu na rurach przy cewkach (wygaszane w IDLE)
  coilAmbientMasks: Object.freeze([
    Object.freeze({ x: -520, y: 46, w: 13, h: 52 }),
    Object.freeze({ x: -456, y: 38, w: 9, h: 62 }),
    Object.freeze({ x: -504, y: 103, w: 41, h: 6 }),
    Object.freeze({ x: -445, y: 103, w: 41, h: 6 })
  ]),
  // Poziomy pasek energetyczny na obudowie nad zolto-czarnym pasem ostrzegawczym (fala xRight -> xLeft)
  housingBar: Object.freeze({ xLeft: -789, xRight: -693, x: -789, y: 61, w: 96, h: 17 }),
  housingBezel: Object.freeze({ x: -795, y: 56, w: 108, h: 27 }),
  // Strefy na sprite'cie turret_p03_barrel.webp (ix=255 to nasada, ix=0 to czubek wylotu)
  barrelRails: Object.freeze([
    Object.freeze({ ix: 160, iy: 38, w: 95, h: 9 }),
    Object.freeze({ ix: 160, iy: 64, w: 95, h: 11 }),
    Object.freeze({ ix: 160, iy: 95, w: 95, h: 7 })
  ]),
  barrelFrontSlot: Object.freeze({ ix: 119, iy: 64, w: 17, h: 11 }),
  muzzleCore: Object.freeze({ ix: 40, iy: 53, w: 13, h: 34 }),
  muzzleBore: Object.freeze({ ix: 2, iy: 42, w: 16, h: 54 })
});

let _plasmaRandState = 9031;
let _sparkCursor = 0;
let _ringCursor = 0;
let _scorchCursor = 0;
let _chunkCursor = 0;
let _smokeCursor = 0;

export function nextPlasmaRand() {
  _plasmaRandState = (_plasmaRandState * 1664525 + 1013904223) >>> 0;
  return _plasmaRandState / 4294967296;
}

export const orbitalPlasmaSparks = new Array(MAX_PLASMA_SPARKS);
for (let i = 0; i < MAX_PLASMA_SPARKS; i++) {
  orbitalPlasmaSparks[i] = { active: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0, size: 4, life: 0, maxLife: 0.35, color: '#fde047', drag: 0.93 };
}

export const orbitalPlasmaRings = new Array(MAX_PLASMA_RINGS);
for (let i = 0; i < MAX_PLASMA_RINGS; i++) {
  orbitalPlasmaRings[i] = { active: false, kind: 0, x: 0, y: 0, angle: 0, startR: 18, endR: 145, life: 0, maxLife: 0.42, color: '#38bdf8' };
}

export const orbitalPlasmaScorches = new Array(MAX_PLASMA_SCORCHES);
for (let i = 0; i < MAX_PLASMA_SCORCHES; i++) {
  orbitalPlasmaScorches[i] = {
    active: false, planetoidId: null, localX: 0, localY: 0, localAngle: 0, localNx: 0, localNy: -1,
    worldX: 0, worldY: 0, worldNx: 0, worldNy: -1, radius: 40, length: 58, life: 0, maxLife: 5.5, seed: 0, ventTimer: 0.18
  };
}

export const orbitalPlasmaChunks = new Array(MAX_PLASMA_CHUNKS);
for (let i = 0; i < MAX_PLASMA_CHUNKS; i++) {
  orbitalPlasmaChunks[i] = {
    active: false, x: 0, y: 0, vx: 0, vy: 0, angle: 0, angVel: 0, size: 16,
    life: 0, maxLife: 1.2, heat: 1.0, bodyColor: '#334155', verts: 5, pts: new Float32Array(10)
  };
}

export const orbitalPlasmaSmoke = new Array(MAX_PLASMA_SMOKE);
for (let i = 0; i < MAX_PLASMA_SMOKE; i++) {
  orbitalPlasmaSmoke[i] = { active: false, x: 0, y: 0, vx: 0, vy: 0, size: 26, maxSize: 72, life: 0, maxLife: 1.35, alpha: 0.38, color: '#1e293b', drag: 0.94 };
}

function clamp01(v) {
  return v <= 0 ? 0 : (v >= 1 ? 1 : v);
}

export function spawnPlasmaSpark(kind, x, y, vx, vy, size, maxLife, color, drag = 0.93) {
  const slot = orbitalPlasmaSparks[_sparkCursor];
  _sparkCursor = (_sparkCursor + 1) % MAX_PLASMA_SPARKS;
  slot.active = true; slot.kind = kind; slot.x = x; slot.y = y; slot.vx = vx; slot.vy = vy;
  slot.size = size; slot.life = maxLife; slot.maxLife = maxLife; slot.color = color; slot.drag = drag;
}

export function spawnPlasmaRing(kind, x, y, angle, startR, endR, maxLife, color) {
  const slot = orbitalPlasmaRings[_ringCursor];
  _ringCursor = (_ringCursor + 1) % MAX_PLASMA_RINGS;
  slot.active = true; slot.kind = kind; slot.x = x; slot.y = y; slot.angle = angle;
  slot.startR = startR; slot.endR = endR; slot.life = maxLife; slot.maxLife = maxLife; slot.color = color;
}

export function spawnPlasmaScorch(planetoidId, localX, localY, localAngle, localNx, localNy, worldX, worldY, worldNx, worldNy, radius = 40, maxLife = 5.5) {
  if (!planetoidId) return;
  const slot = orbitalPlasmaScorches[_scorchCursor];
  _scorchCursor = (_scorchCursor + 1) % MAX_PLASMA_SCORCHES;
  const r = Math.max(18, radius);
  slot.active = true;
  slot.planetoidId = planetoidId;
  slot.localX = localX;
  slot.localY = localY;
  slot.localAngle = localAngle;
  slot.localNx = localNx;
  slot.localNy = localNy;
  slot.worldX = worldX;
  slot.worldY = worldY;
  slot.worldNx = worldNx;
  slot.worldNy = worldNy;
  slot.radius = r;
  slot.length = r * (1.35 + nextPlasmaRand() * 0.45);
  slot.life = maxLife;
  slot.maxLife = maxLife;
  slot.seed = nextPlasmaRand() * 6.28318;
  slot.ventTimer = 0.14 + nextPlasmaRand() * 0.24;
}

export function spawnPlasmaRockDebris(x, y, nx, ny, count = 1) {
  const nLen = Math.hypot(nx || 0, ny || 0);
  const ux = nLen > 1e-5 ? (nx / nLen) : 0;
  const uy = nLen > 1e-5 ? (ny / nLen) : -1;
  const tx = -uy;
  const ty = ux;

  for (let i = 0; i < count; i++) {
    const slot = orbitalPlasmaChunks[_chunkCursor];
    _chunkCursor = (_chunkCursor + 1) % MAX_PLASMA_CHUNKS;

    const normSpd = 190 + nextPlasmaRand() * 340;
    const tangSpd = (nextPlasmaRand() - 0.5) * 620;
    const diameter = 10 + nextPlasmaRand() * 18; // 10..28 px czytelne z panoramy 0.115
    const r = diameter * 0.58;
    const verts = nextPlasmaRand() > 0.38 ? 5 : 4;
    const pts = slot.pts;

    for (let v = 0; v < verts; v++) {
      const ang = (v / verts) * Math.PI * 2 + (nextPlasmaRand() - 0.5) * 0.44;
      const vr = r * (0.62 + nextPlasmaRand() * 0.54);
      pts[v * 2] = Math.cos(ang) * vr;
      pts[v * 2 + 1] = Math.sin(ang) * vr;
    }

    slot.active = true;
    slot.x = x + ux * (4 + nextPlasmaRand() * 10) + tx * ((nextPlasmaRand() - 0.5) * 28);
    slot.y = y + uy * (4 + nextPlasmaRand() * 10) + ty * ((nextPlasmaRand() - 0.5) * 28);
    slot.vx = ux * normSpd + tx * tangSpd;
    slot.vy = uy * normSpd + ty * tangSpd;
    slot.angle = nextPlasmaRand() * Math.PI * 2;
    slot.angVel = (nextPlasmaRand() > 0.5 ? 1 : -1) * (2.6 + nextPlasmaRand() * 7.2);
    slot.size = diameter;
    slot.maxLife = 0.85 + nextPlasmaRand() * 0.75;
    slot.life = slot.maxLife;
    slot.heat = 1.0;
    slot.bodyColor = nextPlasmaRand() > 0.45 ? '#334155' : '#475569';
    slot.verts = verts;
  }
}

export function spawnPlasmaDustPlume(x, y, nx, ny, count = 1, scale = 1.0) {
  const nLen = Math.hypot(nx || 0, ny || 0);
  const ux = nLen > 1e-5 ? (nx / nLen) : 0;
  const uy = nLen > 1e-5 ? (ny / nLen) : -1;
  const tx = -uy;
  const ty = ux;

  for (let i = 0; i < count; i++) {
    const slot = orbitalPlasmaSmoke[_smokeCursor];
    _smokeCursor = (_smokeCursor + 1) % MAX_PLASMA_SMOKE;

    const normSpd = (38 + nextPlasmaRand() * 135) * scale;
    const tangSpd = (nextPlasmaRand() - 0.5) * 320 * scale;
    const baseSz = (20 + nextPlasmaRand() * 18) * scale;
    const colRoll = nextPlasmaRand();

    slot.active = true;
    slot.x = x + ux * (6 + nextPlasmaRand() * 16) + tx * ((nextPlasmaRand() - 0.5) * 38 * scale);
    slot.y = y + uy * (6 + nextPlasmaRand() * 16) + ty * ((nextPlasmaRand() - 0.5) * 38 * scale);
    slot.vx = ux * normSpd + tx * tangSpd;
    slot.vy = uy * normSpd + ty * tangSpd;
    slot.size = baseSz;
    slot.maxSize = baseSz * (2.15 + nextPlasmaRand() * 0.85);
    slot.maxLife = (0.90 + nextPlasmaRand() * 0.70) * Math.max(0.75, scale);
    slot.life = slot.maxLife;
    slot.alpha = 0.28 + nextPlasmaRand() * 0.16;
    slot.color = colRoll < 0.34 ? '#0f172a' : (colRoll < 0.72 ? '#1e293b' : '#334155');
    slot.drag = 0.935;
  }
}

export function spawnPlasmaImpactParticles(x, y, nx, ny, count = 3) {
  const nLen = Math.hypot(nx || 0, ny || 0);
  const ux = nLen > 1e-5 ? (nx / nLen) : 0;
  const uy = nLen > 1e-5 ? (ny / nLen) : -1;
  const tx = -uy;
  const ty = ux;

  for (let i = 0; i < count; i++) {
    const isGlancing = nextPlasmaRand() < 0.66;
    let vx;
    let vy;
    if (isGlancing) {
      const side = nextPlasmaRand() > 0.5 ? 1 : -1;
      const tangSpd = (410 + nextPlasmaRand() * 680) * side;
      const normSpd = 120 + nextPlasmaRand() * 340;
      vx = tx * tangSpd + ux * normSpd;
      vy = ty * tangSpd + uy * normSpd;
    } else {
      const tangSpd = (nextPlasmaRand() - 0.5) * 520;
      const normSpd = 350 + nextPlasmaRand() * 620;
      vx = tx * tangSpd + ux * normSpd;
      vy = ty * tangSpd + uy * normSpd;
    }

    const rCol = nextPlasmaRand();
    const isSlag = rCol >= 0.48 && rCol < 0.80;
    const col = rCol < 0.24
      ? '#ffffff'
      : (rCol < 0.52 ? '#fde047' : (rCol < 0.80 ? '#f97316' : '#7dd3fc'));

    spawnPlasmaSpark(
      isSlag ? 1 : 0,
      x + tx * ((nextPlasmaRand() - 0.5) * 24) + ux * (2 + nextPlasmaRand() * 8),
      y + ty * ((nextPlasmaRand() - 0.5) * 24) + uy * (2 + nextPlasmaRand() * 8),
      vx,
      vy,
      isSlag ? (4.4 + nextPlasmaRand() * 3.0) : (2.8 + nextPlasmaRand() * 2.4),
      0.18 + nextPlasmaRand() * 0.26,
      col,
      isSlag ? 0.94 : 0.92
    );
  }
}

export function spawnPlasmaMuzzleVentSpark(mx, my, cosA, sinA) {
  const px = -sinA;
  const py = cosA;
  const side = nextPlasmaRand() > 0.5 ? 1 : -1;
  const fwd = 160 + nextPlasmaRand() * 320;
  const lat = side * (130 + nextPlasmaRand() * 260);
  spawnPlasmaSpark(
    2,
    mx + px * side * 14,
    my + py * side * 14,
    cosA * fwd + px * lat,
    sinA * fwd + py * lat,
    2.8 + nextPlasmaRand() * 2.4,
    0.16 + nextPlasmaRand() * 0.18,
    nextPlasmaRand() > 0.35 ? '#7dd3fc' : '#ffffff',
    0.90
  );
}

export function spawnPlasmaIgnitionBurst(mx, my, cosA, sinA, fx2, fy2, hitRock, nx, ny) {
  const ang = Math.atan2(sinA, cosA);
  spawnPlasmaRing(1, mx, my, ang, 16, 118, 0.32, '#e0f2fe');
  spawnPlasmaRing(1, mx + cosA * 22, my + sinA * 22, ang, 12, 86, 0.24, '#38bdf8');
  for (let i = 0; i < 10; i++) spawnPlasmaMuzzleVentSpark(mx, my, cosA, sinA);
  if (hitRock) {
    const nAng = Math.atan2(ny || -1, nx || 0);
    spawnPlasmaRing(0, fx2, fy2, nAng, 22, 145, 0.40, '#38bdf8');
    spawnPlasmaRing(0, fx2, fy2, nAng, 14, 108, 0.28, '#fde047');
    spawnPlasmaImpactParticles(fx2, fy2, nx, ny, 16);
    spawnPlasmaRockDebris(fx2, fy2, nx, ny, 8);
    spawnPlasmaDustPlume(fx2, fy2, nx, ny, 7, 1.15);
  }
}

export function updatePlasmaFx(safeDt, stepScale, planetoids = null) {
  const dragExp = stepScale > 0 ? stepScale : 1;

  for (let i = 0; i < MAX_PLASMA_SPARKS; i++) {
    const sp = orbitalPlasmaSparks[i];
    if (!sp.active) continue;
    sp.life -= safeDt;
    if (sp.life <= 0) {
      sp.active = false;
      continue;
    }
    sp.x += sp.vx * safeDt;
    sp.y += sp.vy * safeDt;
    const d = Math.pow(sp.drag, dragExp);
    sp.vx *= d;
    sp.vy *= d;
  }

  for (let i = 0; i < MAX_PLASMA_RINGS; i++) {
    const rg = orbitalPlasmaRings[i];
    if (!rg.active) continue;
    rg.life -= safeDt;
    if (rg.life <= 0) {
      rg.active = false;
    }
  }

  const chunkDrag = Math.pow(0.986, dragExp);
  for (let i = 0; i < MAX_PLASMA_CHUNKS; i++) {
    const ch = orbitalPlasmaChunks[i];
    if (!ch.active) continue;
    ch.life -= safeDt;
    if (ch.life <= 0) {
      ch.active = false;
      continue;
    }
    ch.x += ch.vx * safeDt;
    ch.y += ch.vy * safeDt;
    ch.vx *= chunkDrag;
    ch.vy *= chunkDrag;
    ch.angle += ch.angVel * safeDt;
    ch.heat = clamp01((ch.life / Math.max(0.1, ch.maxLife)) * 1.18 - 0.14);
  }

  for (let i = 0; i < MAX_PLASMA_SMOKE; i++) {
    const sm = orbitalPlasmaSmoke[i];
    if (!sm.active) continue;
    sm.life -= safeDt;
    if (sm.life <= 0) {
      sm.active = false;
      continue;
    }
    sm.x += sm.vx * safeDt;
    sm.y += sm.vy * safeDt;
    const d = Math.pow(sm.drag, dragExp);
    sm.vx *= d;
    sm.vy *= d;
  }

  let ventBudget = 2;
  const hasPlanetoids = Array.isArray(planetoids) && planetoids.length > 0;
  for (let i = 0; i < MAX_PLASMA_SCORCHES; i++) {
    const sc = orbitalPlasmaScorches[i];
    if (!sc.active) continue;
    sc.life -= safeDt;
    if (sc.life <= 0) {
      sc.active = false;
      continue;
    }
    const age = sc.maxLife - sc.life;
    if (age < 2.6 && ventBudget > 0) {
      sc.ventTimer -= safeDt;
      if (sc.ventTimer <= 0) {
        sc.ventTimer = 0.26 + nextPlasmaRand() * 0.40;
        ventBudget--;

        let wx = sc.worldX;
        let wy = sc.worldY;
        let wnx = sc.worldNx;
        let wny = sc.worldNy;
        if (hasPlanetoids) {
          for (let p = 0; p < planetoids.length; p++) {
            const ps = planetoids[p];
            if (ps && ps.id === sc.planetoidId) {
              wx = ps.cx + sc.localX * ps.cos - sc.localY * ps.sin;
              wy = ps.cy + sc.localX * ps.sin + sc.localY * ps.cos;
              wnx = sc.localNx * ps.cos - sc.localNy * ps.sin;
              wny = sc.localNx * ps.sin + sc.localNy * ps.cos;
              sc.worldX = wx;
              sc.worldY = wy;
              sc.worldNx = wnx;
              sc.worldNy = wny;
              break;
            }
          }
        }

        if (nextPlasmaRand() < 0.68) {
          spawnPlasmaDustPlume(wx, wy, wnx, wny, 1, 0.58);
        } else {
          const spd = 85 + nextPlasmaRand() * 145;
          const jx = (nextPlasmaRand() - 0.5) * 90;
          const jy = (nextPlasmaRand() - 0.5) * 90;
          spawnPlasmaSpark(
            3,
            wx,
            wy,
            wnx * spd + jx,
            wny * spd + jy,
            2.6 + nextPlasmaRand() * 1.8,
            0.26 + nextPlasmaRand() * 0.24,
            nextPlasmaRand() > 0.4 ? '#f97316' : '#fde047',
            0.94
          );
        }
      }
    }
  }
}

export function resetPlasmaFx() {
  for (let i = 0; i < MAX_PLASMA_SPARKS; i++) orbitalPlasmaSparks[i].active = false;
  for (let i = 0; i < MAX_PLASMA_RINGS; i++) orbitalPlasmaRings[i].active = false;
  for (let i = 0; i < MAX_PLASMA_SCORCHES; i++) {
    orbitalPlasmaScorches[i].active = false;
    orbitalPlasmaScorches[i].planetoidId = null;
  }
  for (let i = 0; i < MAX_PLASMA_CHUNKS; i++) orbitalPlasmaChunks[i].active = false;
  for (let i = 0; i < MAX_PLASMA_SMOKE; i++) orbitalPlasmaSmoke[i].active = false;
  _sparkCursor = 0;
  _ringCursor = 0;
  _scorchCursor = 0;
  _chunkCursor = 0;
  _smokeCursor = 0;
  _plasmaRandState = 9031;
}

function drawDarkStandbyMask(ctx, x, y, w, h, redPulse, dimFactor = 1.0) {
  if (w <= 0 || h <= 0 || dimFactor <= 0.01) return;
  ctx.fillStyle = '#0f172a';
  ctx.globalAlpha = 0.85 * dimFactor;
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = '#b91c1c';
  ctx.globalAlpha = (0.42 + redPulse * 0.10) * dimFactor;
  ctx.fillRect(x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2));

  ctx.fillStyle = '#dc2626';
  ctx.globalAlpha = (0.24 + redPulse * 0.14) * dimFactor;
  ctx.fillRect(x + 3, y + Math.max(1, h * 0.25), Math.max(1, w - 6), Math.max(1, h * 0.50));
}

function drawCyanGlowRect(ctx, x, y, w, h, intensity, flashBoost = 0) {
  if (w <= 0 || h <= 0 || intensity <= 0.01) return;
  const prevComp = ctx.globalCompositeOperation || 'source-over';
  ctx.globalCompositeOperation = 'lighter';

  ctx.fillStyle = '#38bdf8';
  ctx.globalAlpha = Math.min(0.95, intensity * 0.58);
  ctx.fillRect(x - 2, y - 1, w + 4, h + 2);

  ctx.fillStyle = '#bae6fd';
  ctx.globalAlpha = Math.min(1, intensity * 0.45 + flashBoost * 0.45);
  ctx.fillRect(x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2));

  if (flashBoost > 0.05 || intensity > 0.72) {
    ctx.fillStyle = '#e0f2fe';
    ctx.globalAlpha = Math.min(1, flashBoost * 0.85 + Math.max(0, intensity - 0.72) * 1.1);
    ctx.fillRect(x + Math.max(1, w * 0.18), y + Math.max(1, h * 0.22), Math.max(1, w * 0.64), Math.max(1, h * 0.56));
  }

  ctx.globalCompositeOperation = prevComp;
}

/**
 * Rysowane w lokalnej przestrzeni planetoidy P-03 tuz PO planetoid_p03.webp:
 * maskuje wbudowany cyjan obu cewek reaktora i poziomego paska obudowy w IDLE/standby,
 * a w fazach CHARGING / FIRING / COOLDOWN zapala je dokladnie w sekwencji 4x1 s -> 0.45 s.
 */
const _COIL_PAIR = [PLASMA_P03_LIGHT_ZONES.coilLeft, PLASMA_P03_LIGHT_ZONES.coilRight];

export function drawP03HousingReactorLights(ctx, ps, nowTime) {
  if (!ctx || !ps || !ps.def || !ps.def.turret || ps.def.turret.type !== 'RAILGUN') return;
  const z = PLASMA_P03_LIGHT_ZONES;
  const phase = ps.plasmaPhase || 'IDLE';
  const chargeT = ps.plasmaChargeTimer || 0;
  const beamT = ps.plasmaBeamTimer || 0;
  const heat = ps.plasmaHeat || 0;
  const redPulse = 0.5 + 0.5 * Math.sin(nowTime * 2.6);
  const prevComp = ctx.globalCompositeOperation || 'source-over';

  // 1. Subtelne wygaszenie bocznego odbicia cyjanu wokol cewek gdy reaktor nie swieci pelna moca
  let coilEnergyOverall = 0;
  if (phase === 'CHARGING') coilEnergyOverall = clamp01(chargeT / 4.0);
  else if (phase === 'FIRING') coilEnergyOverall = beamT < 3.0 ? clamp01(beamT / 3.0) : 1.0;
  else if (phase === 'COOLDOWN') coilEnergyOverall = clamp01(heat);

  const ambMaskAlpha = 0.72 * (1 - coilEnergyOverall);
  if (ambMaskAlpha > 0.03) {
    ctx.fillStyle = '#0f172a';
    ctx.globalAlpha = ambMaskAlpha;
    const masks = z.coilAmbientMasks;
    for (let i = 0; i < masks.length; i++) {
      const m = masks[i];
      ctx.fillRect(m.x, m.y, m.w, m.h);
    }
  }

  // 2. Obie pionowe cewki reaktora (4 rowne segmenty od dolu do gory, kazdy po 1.00 s)
  for (let c = 0; c < 2; c++) {
    const coil = _COIL_PAIR[c];
    for (let seg = 0; seg < 4; seg++) {
      // seg 0 = dolny (y = 87..104), seg 3 = gorny (y = 36..53)
      const sy = coil.yBottom - (seg + 1) * coil.segH;
      const sh = coil.segH;

      if (phase === 'IDLE') {
        drawDarkStandbyMask(ctx, coil.x, sy, coil.width, sh, redPulse, 1.0);
      } else if (phase === 'CHARGING') {
        if (chargeT < seg) {
          drawDarkStandbyMask(ctx, coil.x, sy, coil.width, sh, redPulse, 1.0);
        } else if (chargeT < seg + 1) {
          // Aktywny segment wypelnia sie plynnie od dolu do gory w ciagu 1.00 s
          const fillFrac = clamp01(chargeT - seg);
          const litH = sh * fillFrac;
          const unlitH = sh - litH;
          if (unlitH > 0.5) {
            drawDarkStandbyMask(ctx, coil.x, sy, coil.width, unlitH, redPulse, 1.0);
          }
          if (litH > 0.5) {
            drawCyanGlowRect(ctx, coil.x, sy + unlitH, coil.width, litH, 0.55 + fillFrac * 0.40, 0.15);
            // Jasna linia czola fali wewnatrz segmentu
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = '#e0f2fe';
            ctx.globalAlpha = 0.90;
            ctx.fillRect(coil.x, sy + unlitH - 1, coil.width, 2.5);
            ctx.globalCompositeOperation = prevComp;
          }
        } else {
          // Segment w pelni zatrzasniety; krotki jasny blysk przez 0.24 s po zatrzasnieciu
          const sinceLatch = chargeT - (seg + 1);
          const latchFlash = sinceLatch < 0.24 ? (1 - sinceLatch / 0.24) : 0;
          const pulse = 0.80 + 0.20 * Math.sin(nowTime * 18 + seg * 1.3 + c);
          drawCyanGlowRect(ctx, coil.x, sy, coil.width, sh, pulse, latchFlash);
        }
      } else if (phase === 'FIRING') {
        // W ostatnich 3 s promienia cewki stopniowo przygasaja od gory (seg 3) do dolu (seg 0)
        let segLevel = 1.0;
        if (beamT < 3.0) {
          const fracRem = clamp01(beamT / 3.0) * 4.0; // 4.0 -> 0.0
          segLevel = clamp01(fracRem - seg);
        }
        if (segLevel < 0.98) {
          drawDarkStandbyMask(ctx, coil.x, sy, coil.width, sh, redPulse, 1 - segLevel);
        }
        if (segLevel > 0.04) {
          const vib = 0.84 + 0.16 * Math.sin(nowTime * 46 + seg * 2.1 + c * 1.7);
          drawCyanGlowRect(ctx, coil.x, sy, coil.width, sh, segLevel * vib, segLevel * 0.45);
        }
      } else {
        // COOLDOWN: plynne przygasanie z bialoniebieskiego zaru do czerwieni standby
        const cool = clamp01(heat);
        drawDarkStandbyMask(ctx, coil.x, sy, coil.width, sh, redPulse, 1 - cool * 0.85);
        if (cool > 0.05) {
          drawCyanGlowRect(ctx, coil.x, sy, coil.width, sh, cool * 0.72, cool * 0.15);
        }
      }
    }
  }

  // Przeskakujace luki elektryczne miedzy obiema cewkami od segmentu 3 (t >= 2.0 s) oraz podczas FIRING
  const showCoilArcs = (phase === 'CHARGING' && chargeT >= 2.0) || (phase === 'FIRING' && beamT > 0.4);
  if (showCoilArcs) {
    const arcStrength = phase === 'FIRING' ? 1.0 : clamp01((chargeT - 2.0) / 2.0);
    const arcCount = phase === 'FIRING' ? 4 : (chargeT >= 3.0 ? 3 : 2);
    const xA = z.coilLeft.x + z.coilLeft.width - 2;
    const xB = z.coilRight.x + 2;
    const xMid = (xA + xB) * 0.5;
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.6 + arcStrength * 1.6;
    ctx.globalAlpha = 0.55 + arcStrength * 0.42;
    ctx.beginPath();
    for (let a = 0; a < arcCount; a++) {
      const ay = z.coilLeft.yTop + 10 + ((a * 19 + Math.floor(nowTime * 28) * 7) % 48);
      const zig1 = Math.sin(nowTime * 74 + a * 4.1) * 7;
      const zig2 = Math.cos(nowTime * 61 + a * 2.7) * 6;
      ctx.moveTo(xA, ay);
      ctx.lineTo(xMid - 3, ay + zig1);
      ctx.lineTo(xMid + 3, ay + zig2);
      ctx.lineTo(xB, ay + zig1 * 0.35);
    }
    ctx.stroke();
    ctx.globalCompositeOperation = prevComp;
  }

  // 3. Poziomy pasek energetyczny na obudowie (nad zolto-czarnym pasem ostrzegawczym)
  // Wygaszony/czerwony przez cale IDLE i Etap A (0..4.00 s); fala od prawej do lewej w 4.00..4.45 s
  const hb = z.housingBar;
  if (phase === 'IDLE' || (phase === 'CHARGING' && chargeT < 4.0)) {
    drawDarkStandbyMask(ctx, hb.x, hb.y, hb.w, hb.h, redPulse, 1.0);
  } else if (phase === 'CHARGING' && chargeT < 4.45) {
    const waveFrac = clamp01((chargeT - 4.0) / 0.45);
    const litW = hb.w * waveFrac;
    const unlitW = hb.w - litW;
    if (unlitW > 0.5) {
      drawDarkStandbyMask(ctx, hb.x, hb.y, unlitW, hb.h, redPulse, 1.0);
    }
    if (litW > 0.5) {
      const waveX = hb.x + unlitW;
      drawCyanGlowRect(ctx, waveX, hb.y, litW, hb.h, 0.85, 0.35);
      // Bialoniebieski front fali mknacy od prawej do lewej
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.96;
      ctx.fillRect(waveX - 2, hb.y - 2, 7, hb.h + 4);
      ctx.globalCompositeOperation = prevComp;
    }
  } else if (phase === 'CHARGING' || phase === 'FIRING') {
    const vib = 0.85 + 0.15 * Math.sin(nowTime * 52);
    const flash = phase === 'FIRING' ? 0.55 : 0.40;
    drawCyanGlowRect(ctx, hb.x, hb.y, hb.w, hb.h, vib, flash);
  } else {
    const cool = clamp01(heat);
    drawDarkStandbyMask(ctx, hb.x, hb.y, hb.w, hb.h, redPulse, 1 - cool * 0.85);
    if (cool > 0.05) {
      drawCyanGlowRect(ctx, hb.x, hb.y, hb.w, hb.h, cool * 0.72, cool * 0.15);
    }
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;
}

/**
 * Rysowane WEWNATRZ bloku ctx.scale(-1, -1) w turretRenderer.js tuz PO drawImage(sprites.barrel):
 * dokladnie maskuje/zapala 3 szyny lufy, przedni slot i rdzen glowicy wylotowej na turret_p03_barrel.webp.
 * Uwaga na kierunek: w obrazie turret_p03_barrel.webp ix=255 to nasada, ix=0 to czubek wylotu!
 */
export function drawP03BarrelEnergyLights(ctx, ps, nowTime, tipRestX, rec, bH) {
  if (!ctx || !ps) return;
  const z = PLASMA_P03_LIGHT_ZONES;
  const ox = -tipRestX + rec;
  const oy = -bH * 0.5;
  const phase = ps.plasmaPhase || 'IDLE';
  const chargeT = ps.plasmaChargeTimer || 0;
  const heat = ps.plasmaHeat || 0;
  const redPulse = 0.5 + 0.5 * Math.sin(nowTime * 2.6 + 0.8);
  const prevComp = ctx.globalCompositeOperation || 'source-over';

  const rails = z.barrelRails;
  const fSlot = z.barrelFrontSlot;
  const mCore = z.muzzleCore;
  const mBore = z.muzzleBore;

  if (phase === 'IDLE' || (phase === 'CHARGING' && chargeT < 4.45)) {
    for (let i = 0; i < rails.length; i++) {
      const r = rails[i];
      drawDarkStandbyMask(ctx, ox + r.ix, oy + r.iy, r.w, r.h, redPulse, 1.0);
    }
    drawDarkStandbyMask(ctx, ox + fSlot.ix, oy + fSlot.iy, fSlot.w, fSlot.h, redPulse, 1.0);
    drawDarkStandbyMask(ctx, ox + mCore.ix, oy + mCore.iy, mCore.w, mCore.h, redPulse, 1.0);
  } else if (phase === 'CHARGING' && chargeT < 4.85) {
    // 4.45 -> 4.85 s: fala energii mknie od nasady (ix=255) przez szyny i slot do glowicy (ix=53)
    const railFrac = clamp01((chargeT - 4.45) / 0.40);
    const frontIx = 255 - railFrac * (255 - 53); // maleje od 255 do 53

    for (let i = 0; i < rails.length; i++) {
      const r = rails[i];
      const rRight = r.ix + r.w;
      const litSpan = Math.max(0, Math.min(r.w, rRight - frontIx));
      const unlitSpan = r.w - litSpan;
      if (unlitSpan > 0.5) {
        drawDarkStandbyMask(ctx, ox + r.ix, oy + r.iy, unlitSpan, r.h, redPulse, 1.0);
      }
      if (litSpan > 0.5) {
        const lx = ox + r.ix + unlitSpan;
        drawCyanGlowRect(ctx, lx, oy + r.iy, litSpan, r.h, 0.90, 0.45);
        if (unlitSpan > 1) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.96;
          ctx.fillRect(lx - 2, oy + r.iy - 2, 6, r.h + 4);
          ctx.globalCompositeOperation = prevComp;
        }
      }
    }

    // Przedni slot (ix=119..136)
    const fsLit = Math.max(0, Math.min(fSlot.w, (fSlot.ix + fSlot.w) - frontIx));
    const fsUnlit = fSlot.w - fsLit;
    if (fsUnlit > 0.5) drawDarkStandbyMask(ctx, ox + fSlot.ix, oy + fSlot.iy, fsUnlit, fSlot.h, redPulse, 1.0);
    if (fsLit > 0.5) drawCyanGlowRect(ctx, ox + fSlot.ix + fsUnlit, oy + fSlot.iy, fsLit, fSlot.h, 0.95, 0.55);

    // Glowica wylotowa jeszcze zamaskowana do 4.85 s
    drawDarkStandbyMask(ctx, ox + mCore.ix, oy + mCore.iy, mCore.w, mCore.h, redPulse, 1.0);
  } else if (phase === 'CHARGING') {
    // 4.85 -> 5.00 s: szyny na max + glowica wylotowa rozpala sie do bialosci!
    const apexFrac = clamp01((chargeT - 4.85) / 0.15);
    for (let i = 0; i < rails.length; i++) {
      const r = rails[i];
      drawCyanGlowRect(ctx, ox + r.ix, oy + r.iy, r.w, r.h, 0.95, 0.55);
    }
    drawCyanGlowRect(ctx, ox + fSlot.ix, oy + fSlot.iy, fSlot.w, fSlot.h, 1.0, 0.65);
    drawCyanGlowRect(ctx, ox + mCore.ix, oy + mCore.iy, mCore.w, mCore.h, 0.95 + apexFrac * 0.25, 0.55 + apexFrac * 0.45);

    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#38bdf8';
    ctx.globalAlpha = 0.50 + apexFrac * 0.45;
    ctx.fillRect(ox + mBore.ix - 3, oy + mBore.iy + 4, mBore.w + 6, mBore.h - 8);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.65 + apexFrac * 0.35;
    ctx.beginPath();
    ctx.arc(ox + 6, oy + 70, 9 + apexFrac * 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = prevComp;
  } else if (phase === 'FIRING') {
    // Pelny przesterowany bialo-cyjanowy zar wzdluz calej lufy podczas 30 s promienia
    const vib = 0.86 + 0.14 * Math.sin(nowTime * 58);
    for (let i = 0; i < rails.length; i++) {
      const r = rails[i];
      drawCyanGlowRect(ctx, ox + r.ix, oy + r.iy, r.w, r.h, vib, 0.65);
    }
    drawCyanGlowRect(ctx, ox + fSlot.ix, oy + fSlot.iy, fSlot.w, fSlot.h, 1.0, 0.78);
    drawCyanGlowRect(ctx, ox + mCore.ix, oy + mCore.iy, mCore.w, mCore.h, 1.0, 0.90);

    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#e0f2fe';
    ctx.globalAlpha = 0.82 * vib;
    ctx.beginPath();
    ctx.arc(ox + 4, oy + 70, 22 + Math.sin(nowTime * 64) * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = prevComp;
  } else {
    // COOLDOWN
    const cool = clamp01(heat);
    for (let i = 0; i < rails.length; i++) {
      const r = rails[i];
      drawDarkStandbyMask(ctx, ox + r.ix, oy + r.iy, r.w, r.h, redPulse, 1 - cool * 0.85);
      if (cool > 0.05) drawCyanGlowRect(ctx, ox + r.ix, oy + r.iy, r.w, r.h, cool * 0.75, cool * 0.18);
    }
    drawDarkStandbyMask(ctx, ox + fSlot.ix, oy + fSlot.iy, fSlot.w, fSlot.h, redPulse, 1 - cool * 0.85);
    if (cool > 0.05) drawCyanGlowRect(ctx, ox + fSlot.ix, oy + fSlot.iy, fSlot.w, fSlot.h, cool * 0.75, cool * 0.2);
    drawDarkStandbyMask(ctx, ox + mCore.ix, oy + mCore.iy, mCore.w, mCore.h, redPulse, 1 - cool * 0.85);
    if (cool > 0.05) drawCyanGlowRect(ctx, ox + mCore.ix, oy + mCore.iy, mCore.w, mCore.h, cool * 0.80, cool * 0.25);
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;
}

/**
 * Lokalne efekty ladowania przy samej glowicy wylotowej P-03 (ZERO linii lasera celowniczego!):
 * zasysane pierscienie soniczne i krotkie luki koncentracji przy czubku lufy.
 */
export function drawP03MuzzleChargeVfx(ctx, ps, nowTime) {
  if (!ctx || !ps || !ps.def || !ps.def.turret) return;
  const tDef = ps.def.turret;
  const aimA = ps.turretWorldAngle;
  const mLenBase = (tDef.muzzleOffset && tDef.muzzleOffset.x) || tDef.barrelLen || 285;
  const dist = Math.max(0, mLenBase - (ps.railRecoil || 0));
  const mx = ps.turretX + Math.cos(aimA) * dist;
  const my = ps.turretY + Math.sin(aimA) * dist;
  const chargeT = ps.plasmaChargeTimer || (ps.chargeRatio || 0) * 5.0;
  const cr = clamp01(ps.chargeRatio || (chargeT / 5.0));
  const isApex = chargeT >= 4.85 || cr >= 0.96;
  const prevComp = ctx.globalCompositeOperation || 'source-over';

  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(aimA);
  ctx.globalCompositeOperation = 'lighter';

  // Kurczace sie pierscienie soniczne wciagane do glowicy (3 szybkie fale w 4.85..5.00 s,
  // oraz subtelne pulsowanie pola elektromagnetycznego podczas wczesniejszych faz)
  const ringCount = isApex ? 3 : (chargeT >= 4.0 ? 2 : 1);
  for (let r = 0; r < ringCount; r++) {
    const phase = (nowTime * (isApex ? 6.5 : 2.6) + r / ringCount) % 1;
    const inv = 1 - phase; // kurczy sie z zewnatrz do 0
    const rad = 10 + inv * (isApex ? 76 : (26 + cr * 34));
    const offsetX = inv * (isApex ? 44 : 18);
    ctx.save();
    ctx.translate(offsetX, 0);
    ctx.scale(0.38, 1);
    ctx.strokeStyle = isApex ? '#e0f2fe' : '#38bdf8';
    ctx.globalAlpha = (0.30 + cr * 0.55) * Math.sin(phase * Math.PI);
    ctx.lineWidth = isApex ? (2.5 + phase * 4.5) : (1.6 + cr * 2.4);
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Skoncentrowane luki plazmowe u samej glowicy wylotowej (promien <= 42 px, ZERO dlugiej linii)
  ctx.strokeStyle = isApex ? '#ffffff' : '#bae6fd';
  ctx.lineWidth = isApex ? 2.8 : (1.4 + cr * 1.4);
  ctx.globalAlpha = 0.42 + cr * 0.52;
  ctx.beginPath();
  for (let a = 0; a < 3; a++) {
    const ang0 = nowTime * 9 + a * 2.09;
    const rOuter = isApex ? 42 : (18 + cr * 20);
    const sx = Math.cos(ang0) * rOuter * 0.55;
    const sy = Math.sin(ang0) * rOuter;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx * 0.45 + Math.sin(nowTime * 50 + a) * 6, sy * 0.45);
    ctx.lineTo(0, 0);
  }
  ctx.stroke();

  if (isApex) {
    const apexFrac = clamp01((chargeT - 4.85) / 0.15);
    ctx.fillStyle = '#38bdf8';
    ctx.globalAlpha = 0.60 + apexFrac * 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, 26 + apexFrac * 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(0, 0, 12 + apexFrac * 14, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;
  ctx.restore();
}

function fillDiamond(ctx, hx, hyTop, hyBot, color, alpha) {
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(-hx, 0);
  ctx.lineTo(0, -hyTop);
  ctx.lineTo(hx, 0);
  ctx.lineTo(0, hyBot);
  ctx.closePath();
  ctx.fill();
}

function fillHexSlit(ctx, hx, hyTop, hyBot, color, alpha) {
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(-hx, 0);
  ctx.lineTo(-hx * 0.44, -hyTop * 0.88);
  ctx.lineTo(hx * 0.44, -hyTop * 0.92);
  ctx.lineTo(hx, 0);
  ctx.lineTo(hx * 0.46, hyBot * 0.94);
  ctx.lineTo(-hx * 0.46, hyBot * 0.84);
  ctx.closePath();
  ctx.fill();
}

const _scIdx = new Int16Array(MAX_PLASMA_SCORCHES);
const _scCos = new Float32Array(MAX_PLASMA_SCORCHES);
const _scSin = new Float32Array(MAX_PLASMA_SCORCHES);

function traceRotatedDiamond(ctx, lx, ly, ca, sa, hx, hy) {
  const dx = hx * ca, dy = hx * sa;
  const nx = -hy * sa, ny = hy * ca;
  ctx.moveTo(lx - dx, ly - dy);
  ctx.lineTo(lx - nx, ly - ny);
  ctx.lineTo(lx + dx, ly + dy);
  ctx.lineTo(lx + nx, ly + ny);
  ctx.closePath();
}

function traceRotatedHexSlit(ctx, lx, ly, ca, sa, hx, hy) {
  const dx = hx * ca, dy = hx * sa;
  const hx44 = dx * 0.44, hy44 = dy * 0.44;
  const topX = -hy * 0.90 * sa, topY = hy * 0.90 * ca;
  ctx.moveTo(lx - dx, ly - dy);
  ctx.lineTo(lx - hx44 - topX, ly - hy44 - topY);
  ctx.lineTo(lx + hx44 - topX, ly + hy44 - topY);
  ctx.lineTo(lx + dx, ly + dy);
  ctx.lineTo(lx + hx44 + topX, ly + hy44 + topY);
  ctx.lineTo(lx - hx44 + topX, ly - hy44 + topY);
  ctx.closePath();
}

function fillScorchTier(ctx, count, minAge, maxAge, sx, sy, color, alpha, useHex) {
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  let drawn = false;
  for (let k = 0; k < count; k++) {
    const i = _scIdx[k];
    const sc = orbitalPlasmaScorches[i];
    const age = sc.maxLife - sc.life;
    if (age < minAge || age >= maxAge) continue;
    if (useHex) traceRotatedHexSlit(ctx, sc.localX, sc.localY, _scCos[k], _scSin[k], sc.length * sx, sc.radius * sy);
    else traceRotatedDiamond(ctx, sc.localX, sc.localY, _scCos[k], _scSin[k], sc.length * sx, sc.radius * sy);
    drawn = true;
  }
  if (drawn) ctx.fill();
}

/**
 * Zbatchowane rysowanie stygnacych szram lancy plazmowej P-03 przyciete ctx.clip()
 * do wielokatow kolizji planetoidy: ZERO save/translate/rotate/restore per szrama,
 * 1 cos/sin na szrame, 1 beginPath()/fill() na warstwe, bez mikro-detali dla zoom < 0.35.
 * ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji.
 */
export function drawPlasmaScorchesForPlanetoid(ctx, ps, nowTime, zoom = 1) {
  if (!ctx || !ps || !ps.id) return;
  const pid = ps.id;
  let count = 0;
  let hasFresh = false, hasFreshCore = false, hasCool = false, hasCoolCore = false, hasEmber = false;
  const lowDetail = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0 && zoom < 0.35);

  for (let i = 0; i < MAX_PLASMA_SCORCHES; i++) {
    const sc = orbitalPlasmaScorches[i];
    if (!sc.active || sc.planetoidId !== pid) continue;
    if (clamp01(sc.life / Math.max(0.1, sc.maxLife)) <= 0.02) continue;
    _scIdx[count] = i;
    _scCos[count] = Math.cos(sc.localAngle);
    _scSin[count] = Math.sin(sc.localAngle);
    count++;
    const age = sc.maxLife - sc.life;
    if (age < 1.15) {
      hasFresh = true;
      if (!lowDetail && age < 0.75) hasFreshCore = true;
    } else if (age < 3.4) {
      hasCool = true;
      if (!lowDetail && age < 2.4) hasCoolCore = true;
    } else if (age < 4.2) {
      hasEmber = true;
    }
  }
  if (count === 0) return;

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
    for (let v = 1; v < poly.length; v++) ctx.lineTo(poly[v].localX, poly[v].localY);
    ctx.closePath();
    clippedAny = true;
  }
  if (!clippedAny) { ctx.restore(); return; }
  if (typeof ctx.clip === 'function') { plasmaFxStats.clipCalls++; ctx.clip(); }

  const prevComp = ctx.globalCompositeOperation || 'source-over';
  // Warstwa 1: zbatchowane ciemne okopcenie i wypalona bruzda (source-over)
  ctx.globalCompositeOperation = 'source-over';
  fillScorchTier(ctx, count, -Infinity, Infinity, 0.72, 0.70, '#0f172a', 0.68, !lowDetail);
  if (!lowDetail) fillScorchTier(ctx, count, -Infinity, Infinity, 0.49, 0.35, '#090d16', 0.78, true);

  // Warstwa 2: zbatchowany stygnacy zuzel w progach temperaturowych (lighter)
  const pulse = lowDetail ? 1.0 : (0.90 + 0.10 * Math.sin((Number.isFinite(nowTime) ? nowTime : 0) * 12.0));
  ctx.globalCompositeOperation = 'lighter';
  if (hasFresh) {
    fillScorchTier(ctx, count, -Infinity, 1.15, 0.60, 0.42, '#f97316', 0.78 * pulse, false);
    fillScorchTier(ctx, count, -Infinity, 1.15, 0.43, 0.22, '#fef08a', 0.76 * pulse, false);
  }
  if (hasFreshCore) fillScorchTier(ctx, count, -Infinity, 0.75, 0.28, 0.11, '#ffffff', 0.62 * pulse, false);
  if (hasCool) {
    fillScorchTier(ctx, count, 1.15, 3.4, 0.55, 0.36, '#7f1d1d', 0.52 * pulse, false);
    if (!lowDetail) fillScorchTier(ctx, count, 1.15, 3.4, 0.38, 0.19, '#dc2626', 0.54 * pulse, false);
  }
  if (hasCoolCore) fillScorchTier(ctx, count, 1.15, 2.4, 0.23, 0.10, '#f97316', 0.42 * pulse, false);
  if (hasEmber) fillScorchTier(ctx, count, 3.4, 4.2, 0.35, 0.16, '#7f1d1d', 0.24 * pulse, false);

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;
  ctx.restore();
}

/**
 * Ciemny pyl skalny (kontrast dla jasnej lancy plazmowej) oraz latajace, obracajace sie
 * kanciaste odlamki asteroidy z rozżarzona krawedzia stygnaca w locie.
 * ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji.
 */
export function drawPlasmaDustAndDebris(ctx) {
  if (!ctx) return;
  const prevComp = ctx.globalCompositeOperation || 'source-over';

  // 1. Klebiacy sie ciemny pyl skalny i popiol (source-over)
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < MAX_PLASMA_SMOKE; i++) {
    const sm = orbitalPlasmaSmoke[i];
    if (!sm.active) continue;
    const frac = clamp01(sm.life / Math.max(0.05, sm.maxLife));
    const age = 1 - frac;
    const rad = sm.size + (sm.maxSize - sm.size) * age;
    const alpha = sm.alpha * frac * (age < 0.14 ? (age / 0.14) : 1.0);
    if (alpha <= 0.01) continue;

    ctx.fillStyle = sm.color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(sm.x, sm.y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Kanciaste, obracajace sie odlamki skal (10..28 px, 4-5 wierzcholkow, goraca krawedz)
  for (let i = 0; i < MAX_PLASMA_CHUNKS; i++) {
    const ch = orbitalPlasmaChunks[i];
    if (!ch.active) continue;
    const frac = clamp01(ch.life / Math.max(0.05, ch.maxLife));
    const alpha = Math.min(1, frac * 2.4);
    const pts = ch.pts;
    const verts = ch.verts;

    ctx.save();
    ctx.translate(ch.x, ch.y);
    ctx.rotate(ch.angle);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ch.bodyColor;
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let v = 1; v < verts; v++) {
      ctx.lineTo(pts[v * 2], pts[v * 2 + 1]);
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Rozżarzona, swiezo oderwana krawedz skaly (stygnie od bialo-pomaranczowej do ciemnoczerwonej)
    if (ch.heat > 0.06) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = ch.heat > 0.45 ? '#f97316' : '#dc2626';
      ctx.globalAlpha = alpha * Math.min(1, ch.heat * 1.15);
      ctx.lineWidth = 3.8 + ch.heat * 2.4;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      ctx.lineTo(pts[2], pts[3]);
      ctx.lineTo(pts[4], pts[5]);
      ctx.stroke();

      if (ch.heat > 0.42) {
        ctx.strokeStyle = ch.heat > 0.72 ? '#ffffff' : '#fde047';
        ctx.globalAlpha = alpha * clamp01((ch.heat - 0.42) * 1.75);
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(pts[0], pts[1]);
        ctx.lineTo(pts[2], pts[3]);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;
}

function fillPlasmaRibbonPolygon(
  ctx, x1, y1, ux, uy, px, py, len, segs,
  baseHalfW, muzzleScale, jagAmp, freqA, freqB, spdA, spdB, nowTime, seed,
  fillStyle, fillAlpha, edgeStrokeStyle, edgeStrokeWidth, edgeStrokeAlpha
) {
  for (let s = 0; s <= segs; s++) {
    const frac = s / segs;
    const dist = frac * len;
    // Waska, ekstremalnie skupiona przy wylocie, rozszerza sie stozkowo w agresywna lance
    const nozzlePinch = muzzleScale + (1 - muzzleScale) * Math.min(1, dist / 155);
    const flareEnd = 1 + frac * 0.14;
    const wA = Math.sin(dist * freqA - nowTime * spdA + seed);
    const wB = Math.cos(dist * freqB - nowTime * spdB - seed * 1.7);
    const wC = Math.sin(dist * (freqA * 1.85) + nowTime * (spdA * 0.7) + s * 1.3);

    const halfTop = Math.max(1.5, baseHalfW * nozzlePinch * flareEnd + (wA * 0.65 + wB * 0.35) * jagAmp);
    const halfBot = Math.max(1.5, baseHalfW * nozzlePinch * flareEnd + (wC * 0.55 - wB * 0.45) * jagAmp);
    const bx = x1 + ux * dist;
    const by = y1 + uy * dist;

    _beamTopX[s] = bx + px * halfTop;
    _beamTopY[s] = by + py * halfTop;
    _beamBotX[s] = bx - px * halfBot;
    _beamBotY[s] = by - py * halfBot;
  }

  ctx.fillStyle = fillStyle;
  ctx.globalAlpha = fillAlpha;
  ctx.beginPath();
  ctx.moveTo(_beamTopX[0], _beamTopY[0]);
  for (let s = 1; s <= segs; s++) ctx.lineTo(_beamTopX[s], _beamTopY[s]);
  for (let s = segs; s >= 0; s--) ctx.lineTo(_beamBotX[s], _beamBotY[s]);
  ctx.closePath();
  ctx.fill();

  if (edgeStrokeStyle && edgeStrokeWidth > 0 && edgeStrokeAlpha > 0.01) {
    ctx.strokeStyle = edgeStrokeStyle;
    ctx.lineWidth = edgeStrokeWidth;
    ctx.globalAlpha = edgeStrokeAlpha;
    ctx.beginPath();
    ctx.moveTo(_beamTopX[0], _beamTopY[0]);
    for (let s = 1; s <= segs; s++) ctx.lineTo(_beamTopX[s], _beamTopY[s]);
    ctx.moveTo(_beamBotX[0], _beamBotY[0]);
    for (let s = 1; s <= segs; s++) ctx.lineTo(_beamBotX[s], _beamBotY[s]);
    ctx.stroke();
  }
}

/**
 * 30-sekundowa agresywna, zogniskowana lanca plazmowa P-03 (bez gladkiej rury i bez kulek):
 * - poszarpane wielokaty wstegowe jonizacji i plazmy,
 * - cienki, ekstremalnie jaskrawy bialy rdzen tnacy (~16-20 px),
 * - ostre diamenty Macha / szewrony soniczne pedzace wzdluz wiazki,
 * - 2 poszarpane luki elektryczne (bialoniebieski + fioletowo-cyjanowy),
 * - kierunkowy stozek wylotowy z 3 splaszczonymi pierscieniami nadcisnienia i zabkami,
 * - splaszczona, roztopiona wyrwa lawowo-plazmowa zorientowana wzdluz normalnej skaly (hitNx, hitNy),
 * - pulowane fale uderzeniowe oraz szybkie, ostre smugi iskier i lawy.
 * ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji.
 */
export function drawP03GodzillaBeamAndFx(ctx, orbitalBeams, nowTime) {
  if (!ctx) return;
  const prevComp = ctx.globalCompositeOperation || 'source-over';
  const tNow = Number.isFinite(nowTime) ? nowTime : 0;
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'butt';

  // 1. Aktywne lance plazmowe
  if (Array.isArray(orbitalBeams)) {
    for (let i = 0; i < orbitalBeams.length; i++) {
      const bm = orbitalBeams[i];
      if (!bm || !bm.active) continue;

      const dx = bm.x2 - bm.x1;
      const dy = bm.y2 - bm.y1;
      const len = Math.hypot(dx, dy);
      if (len < 2) continue;
      const ux = dx / len;
      const uy = dy / len;
      const px = -uy;
      const py = ux;
      const ang = Math.atan2(dy, dx);

      const fadeOut = bm.continuous ? clamp01(bm.life / 0.35) : clamp01(bm.life / Math.max(0.05, bm.maxLife));
      const rampIn = bm.continuous ? clamp01((bm.elapsed || 0.2) / 0.14) : 1.0;
      const power = fadeOut * (0.45 + 0.55 * rampIn);
      const pulseA = Math.sin(tNow * 38 + i * 1.7);
      const pulseB = Math.cos(tNow * 63 + i * 2.3);
      const segs = Math.min(MAX_BEAM_SAMPLES, Math.max(8, Math.floor(len / 115)));

      // A. Zewnetrzna, niestabilna wstega jonizacji (#0284c7 - bez gladkiej rury!)
      fillPlasmaRibbonPolygon(
        ctx, bm.x1, bm.y1, ux, uy, px, py, len, segs,
        (56 + pulseA * 5) * power, 0.34, 15 * power,
        0.019, 0.047, 36, 58, tNow, i * 2.1,
        '#0284c7', 0.36 * power, '#0284c7', 4.5 * power, 0.52 * power
      );

      // B. Gesty, poszarpany korpus plazmy (#38bdf8)
      fillPlasmaRibbonPolygon(
        ctx, bm.x1, bm.y1, ux, uy, px, py, len, segs,
        (31 + pulseB * 3.5) * power, 0.36, 9.5 * power,
        0.027, 0.064, 48, 74, tNow, i * 3.4 + 1.1,
        '#38bdf8', 0.74 * power, '#38bdf8', 5.5 * power, 0.78 * power
      );

      // C. Skupiony, rozedrgany rdzen tnacy (#e0f2fe -> #f8fafc -> cienka ostra os #ffffff, ~14..22 px)
      fillPlasmaRibbonPolygon(
        ctx, bm.x1, bm.y1, ux, uy, px, py, len, segs,
        (13.5 + pulseA * 1.5) * power, 0.46, 3.4 * power,
        0.039, 0.088, 64, 92, tNow, i * 4.3 + 2.5,
        '#e0f2fe', 0.88 * power, null, 0, 0
      );

      fillPlasmaRibbonPolygon(
        ctx, bm.x1, bm.y1, ux, uy, px, py, len, segs,
        (8.5 + pulseB * 1.2) * power, 0.52, 2.0 * power,
        0.052, 0.11, 78, 108, tNow, i * 5.7,
        '#f8fafc', 0.98 * power, null, 0, 0
      );

      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 1.0 * power;
      ctx.lineWidth = (6.0 + pulseA * 1.2) * power;
      ctx.beginPath();
      for (let s = 0; s <= segs; s++) {
        const dist = (s / segs) * len;
        const jit = (s === 0 || s === segs) ? 0 : Math.sin(s * 4.3 - tNow * 76) * 2.4 * power;
        const cx = bm.x1 + ux * dist + px * jit;
        const cy = bm.y1 + uy * dist + py * jit;
        if (s === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      }
      ctx.stroke();

      // D. Ostre diamenty Macha / szewrony soniczne (Mach shock-chevrons) pedzace wzdluz wiazki
      const chevSpacing = 190;
      const chevTravel = (tNow * 2250) % chevSpacing;
      const maxChevs = Math.min(20, Math.floor(len / chevSpacing) + 1);
      for (let c = 0; c < maxChevs; c++) {
        const dAlong = c * chevSpacing + chevTravel;
        if (dAlong < 42 || dAlong > len - 28) continue;
        const cx = bm.x1 + ux * dAlong;
        const cy = bm.y1 + uy * dAlong;
        const scaleAlong = (0.78 + 0.28 * Math.min(1, dAlong / 240)) * power;
        const wingY = (44 + Math.sin(dAlong * 0.02 - tNow * 26) * 8) * scaleAlong;
        const apexX = 36 * scaleAlong;
        const backX = 28 * scaleAlong;

        ctx.strokeStyle = (c & 1) === 0 ? '#e0f2fe' : '#38bdf8';
        ctx.globalAlpha = 0.84 * power;
        ctx.lineWidth = 5.0 * power;
        ctx.beginPath();
        ctx.moveTo(cx - ux * backX - px * wingY, cy - uy * backX - py * wingY);
        ctx.lineTo(cx + ux * apexX, cy + uy * apexX);
        ctx.lineTo(cx - ux * backX + px * wingY, cy - uy * backX + py * wingY);
        ctx.stroke();

        // Ostry centralny diament Macha w rdzeniu
        const dApex = 22 * scaleAlong;
        const dHalfW = 11 * scaleAlong;
        ctx.fillStyle = '#f8fafc';
        ctx.globalAlpha = 0.82 * power;
        ctx.beginPath();
        ctx.moveTo(cx + ux * dApex, cy + uy * dApex);
        ctx.lineTo(cx + px * dHalfW, cy + py * dHalfW);
        ctx.lineTo(cx - ux * (dApex * 0.72), cy - uy * (dApex * 0.72));
        ctx.lineTo(cx - px * dHalfW, cy - py * dHalfW);
        ctx.closePath();
        ctx.fill();
      }

      // E. 2 poszarpane, cienkie luki elektryczne (bialoniebieski + jasno-fioletowo-cyjanowy)
      for (let arcIdx = 0; arcIdx < 2; arcIdx++) {
        ctx.strokeStyle = arcIdx === 0 ? '#e0f2fe' : '#a5b4fc';
        ctx.globalAlpha = (arcIdx === 0 ? 0.92 : 0.74) * power;
        ctx.lineWidth = (arcIdx === 0 ? 3.5 : 2.5) * power;
        const amp = (arcIdx === 0 ? 64 : 84) * power;
        ctx.beginPath();
        for (let s = 0; s <= segs; s++) {
          const frac = s / segs;
          const dist = frac * len;
          const env = Math.sin(frac * Math.PI);
          const snap = Math.sin(s * 5.9 + tNow * (54 + arcIdx * 19) + arcIdx * 2.4)
            + 0.65 * Math.cos(s * 9.3 - tNow * (41 + arcIdx * 11));
          const jag = snap * 0.62 * amp * env;
          const ax = bm.x1 + ux * dist + px * jag;
          const ay = bm.y1 + uy * dist + py * jag;
          if (s === 0) ctx.moveTo(ax, ay);
          else ctx.lineTo(ax, ay);
        }
        ctx.stroke();
      }

      // F. Ostry, kierunkowy stozek wylotowy (plasma jet flare) + 3 splaszczone pierscienie + zabki (ZERO kulki!)
      ctx.save();
      ctx.translate(bm.x1, bm.y1);
      ctx.rotate(ang);
      for (let j = 0; j < 3; j++) {
        const jLen = (j === 0 ? (195 + pulseA * 22) : (j === 1 ? (146 + pulseB * 16) : (98 + pulseA * 10))) * power;
        const jX0 = j === 0 ? -10 : (j === 1 ? -6 : -3);
        const jY0 = (j === 0 ? 16 : (j === 1 ? 11 : 6)) * power;
        const jX1 = (j === 0 ? 44 : (j === 1 ? 34 : 22)) * power;
        const jY1 = (j === 0 ? 56 : (j === 1 ? 34 : 15)) * power;
        ctx.fillStyle = j === 0 ? '#0284c7' : (j === 1 ? '#38bdf8' : '#f8fafc');
        ctx.globalAlpha = (j === 0 ? 0.54 : (j === 1 ? 0.84 : 0.98)) * power;
        ctx.beginPath();
        ctx.moveTo(jX0, -jY0);
        ctx.lineTo(jX1, -jY1);
        ctx.lineTo(jLen, 0);
        ctx.lineTo(jX1, jY1);
        ctx.lineTo(jX0, jY0);
        ctx.closePath();
        ctx.fill();
      }

      // 3 splaszczone pierscienie nadcisnienia odrzucane ze szczelin glowicy
      for (let r = 0; r < 3; r++) {
        const ph = (tNow * 5.2 + r / 3) % 1;
        const rx = (6 + ph * 64) * power;
        const rRad = (28 + ph * 56) * power;
        ctx.save();
        ctx.translate(rx, 0);
        ctx.scale(0.18, 1);
        ctx.strokeStyle = r === 0 ? '#ffffff' : '#bae6fd';
        ctx.globalAlpha = (1 - ph) * 0.86 * power;
        ctx.lineWidth = Math.max(2.0, (5.5 - ph * 3.0) * power);
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(2, rRad), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Ostre zabki wyladowan wzdluz osi lufy
      ctx.fillStyle = '#e0f2fe';
      ctx.globalAlpha = 0.88 * power;
      for (let sp = 0; sp < 4; sp++) {
        const side = (sp & 1) === 0 ? -1 : 1;
        const tier = sp < 2 ? 1 : 2;
        const spLen = (58 + tier * 24 + Math.sin(tNow * 72 + sp * 2.1) * 16) * power;
        const spY = side * (16 + tier * 17) * power;
        ctx.beginPath();
        ctx.moveTo(4, side * 8 * power);
        ctx.lineTo(spLen, spY);
        ctx.lineTo(22 * power, side * 4 * power);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // G. Splaszczona, rozgrzana wyrwa lawowo-plazmowa wzdluz normalnej skaly (ZERO niebieskiej kulki!)
      if (bm.hitRock) {
        const rawNx = Number.isFinite(bm.hitNx) ? bm.hitNx : (Number.isFinite(bm.nx) ? bm.nx : -ux);
        const rawNy = Number.isFinite(bm.hitNy) ? bm.hitNy : (Number.isFinite(bm.ny) ? bm.ny : -uy);
        const nLen = Math.hypot(rawNx, rawNy);
        const hnx = nLen > 1e-5 ? (rawNx / nLen) : -ux;
        const hny = nLen > 1e-5 ? (rawNy / nLen) : -uy;
        // Styczna (tx, ty) = (-hny, hnx) -> +/-X wzdluz skaly, -Y w kosmos, +Y w glab skaly
        const surfAng = Math.atan2(hnx, -hny);

        ctx.save();
        ctx.translate(bm.x2, bm.y2);
        ctx.rotate(surfAng);

        const sA = (132 + pulseA * 14) * power;
        const sOut = (46 + pulseB * 8) * power;
        const lA = (96 + pulseB * 11) * power;
        // Blekitna zjonizowana plazma -> wsciekla lawa (#ea580c -> #fb923c -> #fde047) -> bialy rdzen
        fillHexSlit(ctx, sA, sOut, 16 * power, '#38bdf8', 0.56 * power);
        fillHexSlit(ctx, lA, (34 + pulseA * 5) * power, 14 * power, '#ea580c', 0.86 * power);
        fillHexSlit(ctx, lA * 0.72, 22 * power, 10 * power, '#fb923c', 0.92 * power);
        fillDiamond(ctx, lA * 0.46, 15 * power, 7 * power, '#fde047', 0.96 * power);
        fillDiamond(ctx, 28 * power, 9 * power, 4 * power, '#ffffff', 1.0 * power);

        // Dynamicznie tanczace jezory plazmy i ognia rozlewajace sie na boki po powierzchni skaly
        for (let t = 0; t < 4; t++) {
          const dir = (t & 1) === 0 ? -1 : 1;
          const flick = Math.sin(tNow * (52 + t * 13) + t * 1.9);
          const reach = (66 + (t >= 2 ? 42 : 0) + flick * 22) * power;
          const lift = -(10 + (t >= 2 ? 12 : 4) + Math.abs(flick) * 14) * power;
          ctx.fillStyle = t < 2 ? '#fde047' : '#38bdf8';
          ctx.globalAlpha = (t < 2 ? 0.90 : 0.72) * power;
          ctx.beginPath();
          ctx.moveTo(dir * 12 * power, 2);
          ctx.lineTo(dir * reach, lift);
          ctx.lineTo(dir * reach * 0.56, lift * 0.25 + 4);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  // 2. Pulowane pierscienie nadcisnienia przy wylocie oraz splaszczone fale uderzeniowe na skale
  for (let i = 0; i < MAX_PLASMA_RINGS; i++) {
    const rg = orbitalPlasmaRings[i];
    if (!rg.active) continue;
    const frac = clamp01(rg.life / Math.max(0.05, rg.maxLife));
    const age = 1 - frac;
    const rad = Math.max(2, rg.startR + (rg.endR - rg.startR) * age);
    ctx.strokeStyle = rg.color;
    ctx.globalAlpha = frac * 0.84;
    ctx.lineWidth = Math.max(2.2, (rg.kind === 0 ? 9.5 : 6.5) * frac);

    ctx.save();
    ctx.translate(rg.x, rg.y);
    if (rg.kind === 1 || rg.kind === 2) {
      ctx.rotate(rg.angle);
      ctx.scale(0.24, 1);
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Splaszczony luk fali uderzeniowej odrywajacy sie w strone normalnej skaly (rg.angle)
      ctx.rotate(rg.angle);
      ctx.scale(0.48, 1);
      ctx.beginPath();
      ctx.arc(0, 0, rad, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Przemyslowy prysznic szybkich, ostrych smug iskier i rozprysku lawy (ZERO wolnych kropek!)
  for (let i = 0; i < MAX_PLASMA_SPARKS; i++) {
    const sp = orbitalPlasmaSparks[i];
    if (!sp.active) continue;
    const frac = clamp01(sp.life / Math.max(0.05, sp.maxLife));
    const trail = sp.kind === 0 ? 0.044 : (sp.kind === 1 ? 0.038 : 0.032);
    ctx.strokeStyle = sp.color;
    ctx.globalAlpha = frac;
    ctx.lineWidth = Math.max(2.0, sp.size * (0.45 + 0.55 * frac));
    ctx.beginPath();
    ctx.moveTo(sp.x - sp.vx * trail, sp.y - sp.vy * trail);
    ctx.lineTo(sp.x, sp.y);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt';
  ctx.globalCompositeOperation = prevComp;
}
