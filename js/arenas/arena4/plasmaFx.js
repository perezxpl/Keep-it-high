// =========================================================================
// ARENAS/ARENA4/PLASMAFX.JS - PULE VFX, MASKI SWIATLOWE I PROMIEN GODZILLI P-03
// Czysty modul-lisc (0 importow, 0 cykli DAG). ZERO alokacji w petli.
// Zaprojektowane pod czytelnosc z bliska oraz z panoramy orbitalnej (zoom ~ 0.115):
// - maskowanie wbudowanego cyjanu P-03 w IDLE (ciemna maska + ciemna czerwien standby),
// - 4-segmentowe ladowanie obu cewek od dolu do gory (0..4 s) + luki elektryczne,
// - fala energii przez poziomy pasek obudowy (4.00..4.45 s), szyny lufy (4.45..4.85 s)
//   i glowice wylotowa z kurczacymi sie pierscieniami sonicznymi (4.85..5.00 s),
// - 30-sekundowy ciagly promien soniczno-plazmowy (aura + korpus + rdzen + strumien
//   pierscieni sonicznych + luki plazmowe + korona wylotu + erupcja 145 px na skale).
// ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO EMOJIS.
// =========================================================================

export const MAX_PLASMA_SPARKS = 140;
export const MAX_PLASMA_RINGS = 28;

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

export function nextPlasmaRand() {
  _plasmaRandState = (_plasmaRandState * 1664525 + 1013904223) >>> 0;
  return _plasmaRandState / 4294967296;
}

export const orbitalPlasmaSparks = new Array(MAX_PLASMA_SPARKS);
for (let i = 0; i < MAX_PLASMA_SPARKS; i++) {
  orbitalPlasmaSparks[i] = {
    active: false,
    kind: 0, // 0 = iskra odbita od skaly, 1 = zar/odprysk plazmowy, 2 = iskra z wylotu
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 4,
    life: 0,
    maxLife: 0.4,
    color: '#38bdf8',
    drag: 0.93
  };
}

export const orbitalPlasmaRings = new Array(MAX_PLASMA_RINGS);
for (let i = 0; i < MAX_PLASMA_RINGS; i++) {
  orbitalPlasmaRings[i] = {
    active: false,
    kind: 0, // 0 = EMP impact ring (do 145 px), 1 = muzzle overpressure ring, 2 = contracting charge suction ring
    x: 0,
    y: 0,
    angle: 0,
    startR: 18,
    endR: 145,
    life: 0,
    maxLife: 0.42,
    color: '#38bdf8'
  };
}

function clamp01(v) {
  return v <= 0 ? 0 : (v >= 1 ? 1 : v);
}

export function spawnPlasmaSpark(kind, x, y, vx, vy, size, maxLife, color, drag = 0.93) {
  const slot = orbitalPlasmaSparks[_sparkCursor];
  _sparkCursor = (_sparkCursor + 1) % MAX_PLASMA_SPARKS;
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

export function spawnPlasmaRing(kind, x, y, angle, startR, endR, maxLife, color) {
  const slot = orbitalPlasmaRings[_ringCursor];
  _ringCursor = (_ringCursor + 1) % MAX_PLASMA_RINGS;
  slot.active = true;
  slot.kind = kind;
  slot.x = x;
  slot.y = y;
  slot.angle = angle;
  slot.startR = startR;
  slot.endR = endR;
  slot.life = maxLife;
  slot.maxLife = maxLife;
  slot.color = color;
}

export function spawnPlasmaImpactParticles(x, y, nx, ny, count = 3) {
  const baseAng = Math.atan2(ny || -1, nx || 0);
  for (let i = 0; i < count; i++) {
    const spread = (nextPlasmaRand() - 0.5) * 2.15;
    const ang = baseAng + spread;
    const spd = 220 + nextPlasmaRand() * 480;
    const isCore = (i & 1) === 0;
    spawnPlasmaSpark(
      isCore ? 0 : 1,
      x + (nextPlasmaRand() - 0.5) * 18,
      y + (nextPlasmaRand() - 0.5) * 18,
      Math.cos(ang) * spd,
      Math.sin(ang) * spd,
      isCore ? (3.8 + nextPlasmaRand() * 3.0) : (5.0 + nextPlasmaRand() * 4.0),
      0.24 + nextPlasmaRand() * 0.28,
      isCore ? '#f0f9ff' : (nextPlasmaRand() > 0.35 ? '#38bdf8' : '#7dd3fc'),
      0.91
    );
  }
}

export function spawnPlasmaMuzzleVentSpark(mx, my, cosA, sinA) {
  const px = -sinA;
  const py = cosA;
  const side = nextPlasmaRand() > 0.5 ? 1 : -1;
  const fwd = 110 + nextPlasmaRand() * 240;
  const lat = side * (90 + nextPlasmaRand() * 190);
  spawnPlasmaSpark(
    2,
    mx + px * side * 14,
    my + py * side * 14,
    cosA * fwd + px * lat,
    sinA * fwd + py * lat,
    3.2 + nextPlasmaRand() * 2.6,
    0.18 + nextPlasmaRand() * 0.20,
    nextPlasmaRand() > 0.4 ? '#bae6fd' : '#ffffff',
    0.89
  );
}

export function spawnPlasmaIgnitionBurst(mx, my, cosA, sinA, fx2, fy2, hitRock, nx, ny) {
  const ang = Math.atan2(sinA, cosA);
  spawnPlasmaRing(1, mx, my, ang, 16, 128, 0.36, '#e0f2fe');
  spawnPlasmaRing(1, mx + cosA * 22, my + sinA * 22, ang, 12, 92, 0.28, '#38bdf8');
  for (let i = 0; i < 8; i++) spawnPlasmaMuzzleVentSpark(mx, my, cosA, sinA);
  if (hitRock) {
    spawnPlasmaRing(0, fx2, fy2, 0, 22, 145, 0.42, '#38bdf8');
    spawnPlasmaRing(0, fx2, fy2, 0, 14, 118, 0.30, '#f0f9ff');
    spawnPlasmaImpactParticles(fx2, fy2, nx, ny, 12);
  }
}

export function updatePlasmaFx(safeDt, stepScale) {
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
}

export function resetPlasmaFx() {
  for (let i = 0; i < MAX_PLASMA_SPARKS; i++) orbitalPlasmaSparks[i].active = false;
  for (let i = 0; i < MAX_PLASMA_RINGS; i++) orbitalPlasmaRings[i].active = false;
  _sparkCursor = 0;
  _ringCursor = 0;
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

/**
 * 30-sekundowy ciagly promien soniczno-plazmowy ("promien Godzilli") + pule pierscieni i iskier.
 * Czytelny zarowno z bliska, jak i z panoramy orbitalnej (zoom ~ 0.115).
 * ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji.
 */
export function drawP03GodzillaBeamAndFx(ctx, orbitalBeams, nowTime) {
  if (!ctx) return;
  const prevComp = ctx.globalCompositeOperation || 'source-over';
  ctx.globalCompositeOperation = 'lighter';

  // 1. Aktywne promienie soniczno-plazmowe (ciagly filar energii)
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

      // Plynne wygaszanie tylko w ostatnich 0.35 s lub po krotkim strzale
      const fadeOut = bm.continuous ? clamp01(bm.life / 0.35) : clamp01(bm.life / Math.max(0.05, bm.maxLife));
      const rampIn = bm.continuous ? clamp01((bm.elapsed || 0.2) / 0.14) : 1.0;
      const power = fadeOut * (0.45 + 0.55 * rampIn);
      const pulseA = Math.sin(nowTime * 34 + i * 1.7);
      const pulseB = Math.cos(nowTime * 57 + i * 2.3);

      // A. Szeroka aura jonizujaca (#0284c7, 124..148 px, czytelna na zoom 0.115)
      const outerW = (134 + pulseA * 12 + pulseB * 5) * power;
      ctx.strokeStyle = '#0284c7';
      ctx.globalAlpha = 0.42 * power;
      ctx.lineWidth = outerW;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();

      // B. Gesty blekitny korpus z harmonicznym falowaniem krawedzi (#38bdf8, 72..86 px)
      const bodyW = (78 + pulseB * 7) * power;
      ctx.strokeStyle = '#38bdf8';
      ctx.globalAlpha = 0.78 * power;
      ctx.lineWidth = bodyW;
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();

      // Harmoniczne falujace wstegi wzdluz krawedzi korpusu (deterministyczne, 0 alokacji)
      const segs = Math.min(22, Math.max(6, Math.floor(len / 140)));
      ctx.strokeStyle = '#7dd3fc';
      ctx.globalAlpha = 0.65 * power;
      ctx.lineWidth = 10 * power;
      for (let side = -1; side <= 1; side += 2) {
        ctx.beginPath();
        for (let s = 0; s <= segs; s++) {
          const frac = s / segs;
          const distAlong = frac * len;
          const wave = Math.sin(distAlong * 0.022 - nowTime * 28 + side * 1.6) * (10 + 5 * pulseA);
          const off = side * (bodyW * 0.42 + wave);
          const wx = bm.x1 + ux * distAlong + px * off;
          const wy = bm.y1 + uy * distAlong + py * off;
          if (s === 0) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();
      }

      // C. Oslepiajacy bialo-lodowy rdzen (#f0f9ff + #ffffff, 28..38 px)
      ctx.strokeStyle = '#f0f9ff';
      ctx.globalAlpha = 0.94 * power;
      ctx.lineWidth = (36 + pulseA * 4) * power;
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 1.0 * power;
      ctx.lineWidth = (22 + pulseB * 3) * power;
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();

      // D. Ciagly strumien pierscieni fal sonicznych (Sonic Shock-Rings) pedzacych wzdluz wiazki
      const ringSpacing = 220;
      const ringTravel = (nowTime * 1650) % ringSpacing;
      const maxRingsAlong = Math.min(18, Math.floor(len / ringSpacing) + 1);
      for (let r = 0; r < maxRingsAlong; r++) {
        const dAlong = r * ringSpacing + ringTravel;
        if (dAlong < 24 || dAlong > len - 18) continue;
        const rx = bm.x1 + ux * dAlong;
        const ry = bm.y1 + uy * dAlong;
        const rRad = (48 + Math.sin(dAlong * 0.015 - nowTime * 20) * 10) * power;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(ang);
        ctx.scale(0.30, 1);
        ctx.strokeStyle = (r & 1) === 0 ? '#e0f2fe' : '#38bdf8';
        ctx.globalAlpha = 0.72 * power;
        ctx.lineWidth = 7.5 * power;
        ctx.beginPath();
        ctx.arc(0, 0, rRad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // E. 3 poszarpane luki plazmowe wijace sie wzdluz wiazki
      for (let arcIdx = 0; arcIdx < 3; arcIdx++) {
        ctx.strokeStyle = arcIdx === 0 ? '#ffffff' : '#bae6fd';
        ctx.globalAlpha = (arcIdx === 0 ? 0.90 : 0.65) * power;
        ctx.lineWidth = (arcIdx === 0 ? 4.5 : 3.0) * power;
        ctx.beginPath();
        for (let s = 0; s <= segs; s++) {
          const frac = s / segs;
          const distAlong = frac * len;
          const envelope = Math.sin(frac * Math.PI);
          const jag = Math.sin(s * 3.7 + nowTime * (44 + arcIdx * 13) + arcIdx * 2.1) *
                      Math.cos(s * 2.1 - nowTime * 31) * (58 * envelope * power);
          const ax = bm.x1 + ux * distAlong + px * jag;
          const ay = bm.y1 + uy * distAlong + py * jag;
          if (s === 0) ctx.moveTo(ax, ay);
          else ctx.lineTo(ax, ay);
        }
        ctx.stroke();
      }

      // F. Potezna korona wylotowa u wylotu lufy (x1, y1)
      ctx.fillStyle = '#0284c7';
      ctx.globalAlpha = 0.52 * power;
      ctx.beginPath();
      ctx.arc(bm.x1, bm.y1, (86 + pulseA * 10) * power, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#38bdf8';
      ctx.globalAlpha = 0.85 * power;
      ctx.beginPath();
      ctx.arc(bm.x1, bm.y1, (54 + pulseB * 6) * power, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 1.0 * power;
      ctx.beginPath();
      ctx.arc(bm.x1, bm.y1, (28 + pulseA * 4) * power, 0, Math.PI * 2);
      ctx.fill();

      // G. Wrzaca erupcja w punkcie uderzenia w skale (x2, y2, do 145 px)
      if (bm.hitRock) {
        const erupR = (118 + pulseA * 18) * power;
        ctx.fillStyle = '#0284c7';
        ctx.globalAlpha = 0.44 * power;
        ctx.beginPath();
        ctx.arc(bm.x2, bm.y2, erupR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#38bdf8';
        ctx.globalAlpha = 0.78 * power;
        ctx.beginPath();
        ctx.arc(bm.x2, bm.y2, erupR * 0.68, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f0f9ff';
        ctx.globalAlpha = 0.95 * power;
        ctx.beginPath();
        ctx.arc(bm.x2, bm.y2, erupR * 0.36, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 1.0 * power;
        ctx.beginPath();
        ctx.arc(bm.x2, bm.y2, erupR * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 2. Pulowane pierscienie EMP (trafienie 145 px) i pierscienie nadcisnienia przy wylocie
  for (let i = 0; i < MAX_PLASMA_RINGS; i++) {
    const rg = orbitalPlasmaRings[i];
    if (!rg.active) continue;
    const frac = clamp01(rg.life / Math.max(0.05, rg.maxLife));
    const age = 1 - frac;
    const rad = rg.startR + (rg.endR - rg.startR) * age;
    ctx.strokeStyle = rg.color;
    ctx.globalAlpha = frac * 0.84;
    ctx.lineWidth = Math.max(2.5, (rg.kind === 0 ? 12 : 8) * frac);
    if (rg.kind === 1 || rg.kind === 2) {
      ctx.save();
      ctx.translate(rg.x, rg.y);
      ctx.rotate(rg.angle);
      ctx.scale(0.36, 1);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, rad), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, Math.max(2, rad), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 3. Pulowane cyjanowo-biale iskry odbijajace sie od skaly i z wylotu
  for (let i = 0; i < MAX_PLASMA_SPARKS; i++) {
    const sp = orbitalPlasmaSparks[i];
    if (!sp.active) continue;
    const frac = clamp01(sp.life / Math.max(0.05, sp.maxLife));
    if (sp.kind === 1) {
      ctx.fillStyle = sp.color;
      ctx.globalAlpha = frac * 0.90;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size * (0.45 + 0.55 * frac), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = sp.color;
      ctx.globalAlpha = frac;
      ctx.lineWidth = Math.max(2.2, sp.size * frac);
      ctx.beginPath();
      ctx.moveTo(sp.x - sp.vx * 0.036, sp.y - sp.vy * 0.036);
      ctx.lineTo(sp.x, sp.y);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt';
  ctx.globalCompositeOperation = prevComp;
}
