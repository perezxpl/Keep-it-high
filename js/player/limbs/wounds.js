// =========================================================================
// PLAYER/LIMBS/WOUNDS.JS - RANY BITEWNE, KREW I KIKUTY KONCZYN
// =========================================================================

import { DEFAULT_VISUALS } from '../hair.js';
import { isSleeveless } from '../torso.js';

/**
 * Rysuje poszarpany kikut miesniowy i odlamana kosc w miejscu urwanej konczyny
 */
export function drawLimbStump(ctx, x, y, angle, type, facing, visuals, isFront) {
  const v = visuals || DEFAULT_VISUALS;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(facing, 1);

  if (type === 'arm') {
    const isSleevelessArm = isSleeveless(v.torsoStyle) || (Boolean(v.sleeveless) && !v.torsoStyle);
    if (!isSleevelessArm) {
      ctx.fillStyle = isFront ? (v.torsoColor || v.armColorFront || '#dc2626') : (v.torsoColor || v.armColorBack || '#991b1b');
      ctx.beginPath();
      ctx.moveTo(-3, -3.5);
      ctx.lineTo(4.5, -3.5);
      ctx.lineTo(5.5, 3.5);
      ctx.lineTo(-3, 3.5);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(5, 0, 3.5, 4.0, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.ellipse(5.5, 0, 2.2, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(4.5, -1.0, 4.5, 2.0);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(8.0, -1.2, 1.2, 2.4);

    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.arc(5, 0, 1.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = isFront ? v.shortsColor0 : v.shortsColor2;
    ctx.beginPath();
    ctx.moveTo(-4.5, 0);
    ctx.lineTo(4.5, 0);
    ctx.lineTo(4.0, 6.5);
    ctx.lineTo(-4.0, 6.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(0, 7.0, 4.5, 3.0, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.ellipse(0, 7.2, 3.0, 2.0, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-1.2, 6.0, 2.4, 4.5);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-1.5, 9.5, 3.0, 1.2);

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(1.2, 12.0, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Rysuje otwor wlotowy pocisku z okopcona krawedzia balistyczna, kraterem i wsiaknieta plama krwi
 */
export function drawBulletPuncture(ctx, x, y, radius, alpha) {
  if (alpha <= 0.02) return;
  ctx.save();
  const effAlpha = Math.min(1.0, alpha);

  // 1. Ciemna plama krwi wsiakajaca w tkanine/kamizelke wokol wlotu pocisku
  ctx.fillStyle = '#450a0a';
  ctx.globalAlpha = effAlpha * 0.35;
  ctx.beginPath();
  ctx.arc(x, y, radius * 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#7f1d1d';
  ctx.globalAlpha = effAlpha * 0.75;
  ctx.beginPath();
  ctx.arc(x, y, radius * 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = effAlpha;

  // 2. Okopcona, postrzepiona krawedz wlotu (ballistic powder burn / frayed Kevlar rim)
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(x, y, radius * 1.35, 0, Math.PI * 2);
  ctx.fill();

  // 3. Ciemna jama przestrzeliny (entry cavity)
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.85, 0, Math.PI * 2);
  ctx.fill();

  // 4. Swieza krew wyplywajaca z krawedzi otworu (bright arterial rim highlight)
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.75, 0.25 * Math.PI, 1.25 * Math.PI);
  ctx.stroke();

  ctx.restore();
}

/**
 * Rysuje poszarpana rane cieta lub odlamkowa z zakrwawionymi krawedziami
 */
export function drawShrapnelSlash(ctx, x1, y1, x2, y2, width, alpha) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1.0, alpha);
  ctx.lineCap = 'round';

  // Gleboki bordowy rdzen rozciecia z realistycznym obrysem rany
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = width + 1.2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.restore();
}

/**
 * Rysuje realistyczna strozke krwi splywajaca w dol z kropla na koncu
 */
export function drawBloodTrickle(ctx, startX, startY, len, curveX, width, alpha) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1.0, alpha);
  ctx.lineCap = 'round';

  const endX = startX + curveX;
  const endY = startY + len;
  const midX = startX + curveX * 0.45;
  const midY = startY + len * 0.55;

  // Glowna ciemnoczerwona strozka
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = width + 0.6;
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(midX, midY);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  // Kropla zbierajaca sie na koncu strozki
  ctx.fillStyle = '#7f1d1d';
  ctx.beginPath();
  ctx.arc(endX, endY + 0.4, width * 0.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Rysuje rozlana, wsiaknieta plame krwi na tkaninie munduru / kamizelki
 */
export function drawBloodSoak(ctx, cx, cy, rx, ry, alpha) {
  if (alpha <= 0.02) return;
  ctx.save();
  const effAlpha = Math.min(1.0, alpha);
  ctx.fillStyle = '#7f1d1d';
  ctx.globalAlpha = effAlpha * 0.65;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Rysuje mikro-odpryski i plamki krwi w stalych wspolrzednych (zgrupowane w 1 fill)
 */
export function drawBloodSpecks(ctx, specks, alpha) {
  if (alpha <= 0.02 || !specks || specks.length === 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1.0, alpha);
  ctx.fillStyle = '#991b1b';
  ctx.beginPath();
  for (let i = 0; i < specks.length; i++) {
    const s = specks[i];
    ctx.moveTo(s[0] + s[2], s[1]);
    ctx.arc(s[0], s[1], s[2], 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

/**
 * Renderuje rany i slady krwi na torsie oraz kamizelce kuloodpornej / plate carrierze
 */
export function drawTorsoWounds(ctx, dmgRatio, absCos, absSin, cosYaw, plateW, waistHalfW, shoulderHalfW, isLookingAway) {
  if (dmgRatio < 0.15) return;

  const t1 = Math.min(1.0, Math.max(0.0, (dmgRatio - 0.15) / 0.22));
  const t2 = Math.min(1.0, Math.max(0.0, (dmgRatio - 0.37) / 0.25));
  const t3 = Math.min(1.0, Math.max(0.0, (dmgRatio - 0.62) / 0.28));

  const facingSign = cosYaw >= 0 ? 1 : -1;

  if (!isLookingAway) {
    // PRZOD KAMIZELKI TAKTYCZNEJ / KLATKA PIERSIOWA
    if (t1 > 0) {
      drawShrapnelSlash(ctx, -plateW * 0.28 * facingSign, -19.5, -plateW * 0.12 * facingSign, -17.0, 0.9, t1 * 0.85);
      drawBloodSpecks(ctx, [
        [plateW * 0.18 * facingSign, -14.5, 0.7],
        [plateW * 0.25 * facingSign, -16.0, 0.6],
        [-plateW * 0.08 * facingSign, -11.0, 0.65]
      ], t1 * 0.8);
    }

    if (t2 > 0) {
      const b1X = plateW * 0.22 * facingSign;
      const b1Y = -17.2;
      drawBulletPuncture(ctx, b1X, b1Y, 1.25, t2);
      drawBloodTrickle(ctx, b1X, b1Y + 1.2, 5.0, -0.6 * facingSign, 0.9, t2);

      const b2X = -plateW * 0.24 * facingSign;
      const b2Y = -12.0;
      drawBulletPuncture(ctx, b2X, b2Y, 1.35, t2);
      drawBloodTrickle(ctx, b2X, b2Y + 1.4, 5.5, 0.8 * facingSign, 1.0, t2);
      drawBloodSoak(ctx, b2X - 0.5, b2Y + 1.0, 3.8, 2.6, t2 * 0.75);

      drawShrapnelSlash(ctx, plateW * 0.10 * facingSign, -23.5, plateW * 0.22 * facingSign, -22.0, 0.8, t2 * 0.9);
    }

    if (t3 > 0) {
      const b3X = plateW * 0.04 * facingSign;
      const b3Y = -7.5;
      drawBulletPuncture(ctx, b3X, b3Y, 1.5, t3);
      drawBloodTrickle(ctx, b3X, b3Y + 1.5, 7.8, -0.4 * facingSign, 1.2, t3);

      drawShrapnelSlash(ctx, plateW * 0.32 * facingSign, -10.5, plateW * 0.16 * facingSign, -6.5, 1.2, t3);

      drawBloodSoak(ctx, b3X + 1.0, -6.0, 5.2, 3.5, t3 * 0.85);
      drawBloodSoak(ctx, -plateW * 0.18 * facingSign, -10.0, 4.5, 3.0, t3 * 0.80);

      drawBloodSpecks(ctx, [
        [plateW * 0.12 * facingSign, -8.0, 0.9],
        [-plateW * 0.30 * facingSign, -8.5, 0.8],
        [plateW * 0.28 * facingSign, -4.5, 0.7],
        [0.0, -2.5, 0.85]
      ], t3);
    }
  } else {
    // TYL KAMIZELKI / PLECY
    if (t1 > 0) {
      drawShrapnelSlash(ctx, -plateW * 0.22, -18.0, -plateW * 0.05, -16.0, 0.9, t1 * 0.85);
      drawBloodSpecks(ctx, [
        [plateW * 0.20, -15.0, 0.7],
        [-plateW * 0.15, -12.0, 0.6]
      ], t1 * 0.8);
    }

    if (t2 > 0) {
      const bBack1X = plateW * 0.22;
      const bBack1Y = -15.5;
      drawBulletPuncture(ctx, bBack1X, bBack1Y, 1.3, t2);
      drawBloodTrickle(ctx, bBack1X, bBack1Y + 1.2, 5.0, 0.5, 0.9, t2);
      drawBloodSoak(ctx, bBack1X, bBack1Y, 3.5, 2.5, t2 * 0.7);
    }

    if (t3 > 0) {
      const bBack2X = -plateW * 0.18;
      const bBack2Y = -9.0;
      drawBulletPuncture(ctx, bBack2X, bBack2Y, 1.4, t3);
      drawBloodTrickle(ctx, bBack2X, bBack2Y + 1.4, 7.0, -0.6, 1.1, t3);
      drawBloodSoak(ctx, 0, -8.0, 5.0, 3.2, t3 * 0.85);
    }
  }
}

/**
 * Renderuje rany i struzki krwi na profilu glowy
 */
export function drawHeadWoundsProfile(ctx, dmgRatio) {
  if (dmgRatio < 0.15) return;

  const t1 = Math.min(1.0, Math.max(0.0, (dmgRatio - 0.15) / 0.22));
  const t2 = Math.min(1.0, Math.max(0.0, (dmgRatio - 0.37) / 0.25));
  const t3 = Math.min(1.0, Math.max(0.0, (dmgRatio - 0.62) / 0.28));

  if (t1 > 0) {
    drawShrapnelSlash(ctx, 2.2, -4.1, 3.4, -3.6, 0.65, t1 * 0.9);
    drawBloodSpecks(ctx, [[3.6, -3.5, 0.45]], t1);
  }

  if (t2 > 0) {
    drawShrapnelSlash(ctx, 1.8, -4.3, 3.6, -3.6, 0.85, t2);
    drawBloodTrickle(ctx, 2.0, -3.7, 3.2, -0.6, 0.75, t2);
    drawShrapnelSlash(ctx, 4.8, 1.8, 5.3, 2.4, 0.75, t2);
    drawBloodSpecks(ctx, [[5.2, 2.5, 0.55]], t2);
    drawShrapnelSlash(ctx, 2.6, 0.2, 3.6, 0.8, 0.65, t2 * 0.85);
  }

  if (t3 > 0) {
    drawBloodTrickle(ctx, 4.9, 2.4, 3.0, -0.6, 0.85, t3);
    drawBloodSoak(ctx, 0.6, -5.4, 1.8, 1.2, t3 * 0.8);
    drawShrapnelSlash(ctx, -0.2, -5.6, 1.6, -5.0, 0.8, t3);
    drawBloodSpecks(ctx, [
      [3.2, 1.6, 0.5],
      [1.4, -1.0, 0.45],
      [3.8, 4.5, 0.6]
    ], t3);
  }
}

/**
 * Renderuje rany na twarzy w widoku z przodu / 3/4
 */
export function drawHeadWoundsFront(ctx, dmgRatio) {
  if (dmgRatio < 0.15) return;

  const t1 = Math.min(1.0, Math.max(0.0, (dmgRatio - 0.15) / 0.22));
  const t2 = Math.min(1.0, Math.max(0.0, (dmgRatio - 0.37) / 0.25));
  const t3 = Math.min(1.0, Math.max(0.0, (dmgRatio - 0.62) / 0.28));

  if (t1 > 0) {
    drawShrapnelSlash(ctx, 1.4, -3.2, 2.8, -2.8, 0.65, t1 * 0.9);
    drawBloodSpecks(ctx, [[2.9, -2.7, 0.45]], t1);
  }

  if (t2 > 0) {
    drawBloodTrickle(ctx, 2.2, -2.7, 3.4, 0.4, 0.75, t2);
    drawShrapnelSlash(ctx, 0.4, 2.2, 1.2, 2.7, 0.75, t2);
    drawShrapnelSlash(ctx, -2.8, 0.2, -1.6, 0.8, 0.65, t2 * 0.85);
  }

  if (t3 > 0) {
    drawBloodTrickle(ctx, 0.8, 2.6, 2.8, -0.2, 0.85, t3);
    drawShrapnelSlash(ctx, -3.2, -2.5, -2.0, -1.8, 0.8, t3);
    drawBloodSoak(ctx, -2.4, -2.0, 1.5, 1.0, t3 * 0.75);
    drawBloodSpecks(ctx, [
      [-1.2, 1.5, 0.5],
      [2.0, 0.8, 0.45],
      [0.6, 4.8, 0.6]
    ], t3);
  }
}

/**
 * Renderuje rany z tylu glowy / helmu
 */
export function drawHeadWoundsAway(ctx, dmgRatio) {
  if (dmgRatio < 0.25) return;
  const t2 = Math.min(1.0, Math.max(0.0, (dmgRatio - 0.25) / 0.30));
  const t3 = Math.min(1.0, Math.max(0.0, (dmgRatio - 0.60) / 0.30));

  if (t2 > 0) {
    drawShrapnelSlash(ctx, -2.0, 2.2, 1.2, 2.8, 0.8, t2 * 0.85);
    drawBloodSpecks(ctx, [[-0.5, 3.2, 0.55]], t2);
  }
  if (t3 > 0) {
    drawBloodSoak(ctx, 0.0, 2.5, 2.5, 1.8, t3 * 0.75);
    drawBloodTrickle(ctx, 0.2, 2.8, 3.2, 0.4, 0.8, t3);
  }
}

/**
 * Rysuje rany i slady krwi na ramieniu / bicepsie
 */
export function drawUpperArmWounds(ctx, upperLen, armHalfH, armDmgRatio, isFront) {
  if (armDmgRatio < 0.15) return;

  const t1 = Math.min(1.0, Math.max(0.0, (armDmgRatio - 0.15) / 0.22));
  const t2 = Math.min(1.0, Math.max(0.0, (armDmgRatio - 0.37) / 0.25));
  const t3 = Math.min(1.0, Math.max(0.0, (armDmgRatio - 0.62) / 0.28));

  if (isFront) {
    if (t1 > 0) {
      drawShrapnelSlash(ctx, upperLen * 0.28, -armHalfH * 0.75, upperLen * 0.48, -armHalfH * 0.35, 0.7, t1 * 0.85);
    }
    if (t2 > 0) {
      drawShrapnelSlash(ctx, upperLen * 0.42, -armHalfH * 0.85, upperLen * 0.72, -armHalfH * 0.55, 0.9, t2);
      drawBloodTrickle(ctx, upperLen * 0.60, -armHalfH * 0.65, 4.2, upperLen * 0.15, 0.8, t2);
      drawBloodSoak(ctx, upperLen * 0.55, -armHalfH * 0.6, 2.8, 1.8, t2 * 0.75);
    }
    if (t3 > 0) {
      drawBulletPuncture(ctx, upperLen * 0.52, 0.0, 1.15, t3);
      drawBloodSpecks(ctx, [[upperLen * 0.35, armHalfH * 0.3, 0.6], [upperLen * 0.75, 0.4, 0.55]], t3);
    }
  } else {
    if (t1 > 0) {
      drawShrapnelSlash(ctx, upperLen * 0.35, armHalfH * 0.35, upperLen * 0.55, armHalfH * 0.70, 0.7, t1 * 0.8);
    }
    if (t2 > 0) {
      drawBulletPuncture(ctx, upperLen * 0.48, -armHalfH * 0.2, 1.1, t2);
      drawBloodTrickle(ctx, upperLen * 0.48, 0.0, 4.0, upperLen * 0.1, 0.75, t2);
    }
    if (t3 > 0) {
      drawBloodSoak(ctx, upperLen * 0.50, 0.0, 3.2, 2.0, t3 * 0.8);
    }
  }
}

/**
 * Rysuje rany i rozciecia na przedramieniu i dloni
 */
export function drawForearmWounds(ctx, foreLen, wristR, armDmgRatio, isFront) {
  if (armDmgRatio < 0.25) return;

  const t2 = Math.min(1.0, Math.max(0.0, (armDmgRatio - 0.25) / 0.30));
  const t3 = Math.min(1.0, Math.max(0.0, (armDmgRatio - 0.60) / 0.28));

  if (isFront) {
    if (t2 > 0) {
      drawShrapnelSlash(ctx, foreLen * 0.25, -wristR * 0.6, foreLen * 0.60, -wristR * 0.35, 0.8, t2);
      drawBloodTrickle(ctx, foreLen * 0.50, -wristR * 0.4, 4.5, foreLen * 0.2, 0.75, t2);
      drawBloodSoak(ctx, foreLen * 0.45, -wristR * 0.3, 2.5, 1.6, t2 * 0.7);
    }
    if (t3 > 0) {
      drawShrapnelSlash(ctx, foreLen * 0.55, wristR * 0.2, foreLen * 0.82, wristR * 0.45, 0.9, t3);
      drawBloodSpecks(ctx, [[foreLen * 0.88, -0.4, 0.65], [foreLen * 0.95, 0.6, 0.55]], t3);
    }
  } else {
    if (t2 > 0) {
      drawShrapnelSlash(ctx, foreLen * 0.35, 0.0, foreLen * 0.68, wristR * 0.3, 0.75, t2 * 0.85);
      drawBloodTrickle(ctx, foreLen * 0.55, 0.0, 4.0, foreLen * 0.15, 0.7, t2);
    }
    if (t3 > 0) {
      drawBloodSoak(ctx, foreLen * 0.50, 0.0, 2.8, 1.8, t3 * 0.8);
    }
  }
}

/**
 * Rysuje rany postrzalowe i rozdarcia bojowek na udzie
 */
export function drawThighWounds(ctx, l1, thighHalfH, legDmgRatio, isFrontLeg) {
  if (legDmgRatio < 0.15) return;

  const t1 = Math.min(1.0, Math.max(0.0, (legDmgRatio - 0.15) / 0.22));
  const t2 = Math.min(1.0, Math.max(0.0, (legDmgRatio - 0.37) / 0.25));
  const t3 = Math.min(1.0, Math.max(0.0, (legDmgRatio - 0.62) / 0.28));

  if (isFrontLeg) {
    if (t1 > 0) {
      drawShrapnelSlash(ctx, l1 * 0.35, -thighHalfH * 0.30, l1 * 0.48, -thighHalfH * 0.15, 0.75, t1 * 0.85);
      drawBloodSpecks(ctx, [[l1 * 0.42, -thighHalfH * 0.25, 0.6]], t1);
    }
    if (t2 > 0) {
      const bLegX = l1 * 0.48;
      const bLegY = -thighHalfH * 0.35;
      drawBulletPuncture(ctx, bLegX, bLegY, 1.25, t2);
      drawBloodSoak(ctx, bLegX, bLegY, 4.0, 2.8, t2 * 0.85);
      drawBloodTrickle(ctx, bLegX, bLegY + 1.2, 5.5, l1 * 0.22, 0.9, t2);
    }
    if (t3 > 0) {
      drawShrapnelSlash(ctx, l1 * 0.68, thighHalfH * 0.30, l1 * 0.88, thighHalfH * 0.10, 1.1, t3);
      drawBloodSoak(ctx, l1 * 0.75, 0.0, 5.0, 3.2, t3 * 0.85);
      drawBloodSpecks(ctx, [[l1 * 0.30, thighHalfH * 0.35, 0.7], [l1 * 0.60, -thighHalfH * 0.20, 0.8]], t3);
    }
  } else {
    if (t1 > 0) {
      drawShrapnelSlash(ctx, l1 * 0.40, 0.0, l1 * 0.58, thighHalfH * 0.25, 0.75, t1 * 0.8);
    }
    if (t2 > 0) {
      drawShrapnelSlash(ctx, l1 * 0.52, -thighHalfH * 0.25, l1 * 0.75, 0.0, 0.9, t2);
      drawBloodTrickle(ctx, l1 * 0.60, 0.0, 4.5, l1 * 0.15, 0.8, t2);
      drawBloodSoak(ctx, l1 * 0.60, 0.0, 3.5, 2.2, t2 * 0.75);
    }
    if (t3 > 0) {
      const bLegBackX = l1 * 0.38;
      drawBulletPuncture(ctx, bLegBackX, 0.0, 1.2, t3);
      drawBloodSoak(ctx, bLegBackX, 0.0, 4.2, 2.8, t3 * 0.8);
    }
  }
}

/**
 * Rysuje rany na lydce / uszkodzenia tkaniny
 */
export function drawShinWounds(ctx, l2, calfBulge, legDmgRatio, isFrontLeg) {
  if (legDmgRatio < 0.15) return;

  const t1 = Math.min(1.0, Math.max(0.0, (legDmgRatio - 0.15) / 0.22));
  const t2 = Math.min(1.0, Math.max(0.0, (legDmgRatio - 0.37) / 0.25));
  const t3 = Math.min(1.0, Math.max(0.0, (legDmgRatio - 0.62) / 0.28));

  if (isFrontLeg) {
    if (t1 > 0) {
      drawShrapnelSlash(ctx, 0.5, -calfBulge * 0.25, 2.5, calfBulge * 0.15, 0.65, t1 * 0.8);
    }
    if (t2 > 0) {
      drawShrapnelSlash(ctx, 0.2, -calfBulge * 0.3, 2.8, calfBulge * 0.25, 0.9, t2);
      drawBloodSoak(ctx, 1.5, 0.0, 2.8, 2.4, t2 * 0.75);
      drawShrapnelSlash(ctx, l2 * 0.32, calfBulge * 0.30, l2 * 0.54, calfBulge * 0.50, 0.85, t2);
      drawBloodTrickle(ctx, l2 * 0.40, calfBulge * 0.35, 5.0, l2 * 0.15, 0.8, t2);
    }
    if (t3 > 0) {
      const bShinX = l2 * 0.45;
      drawBulletPuncture(ctx, bShinX, 0.0, 1.2, t3);
      drawBloodSoak(ctx, l2 - 5.0, 0.0, 3.8, 2.6, t3 * 0.85);
      drawBloodTrickle(ctx, bShinX, 1.0, 6.0, l2 * 0.20, 0.95, t3);
      drawBloodSpecks(ctx, [[l2 - 3.0, -1.2, 0.7], [l2 - 2.0, 1.5, 0.65]], t3);
    }
  } else {
    if (t1 > 0) {
      drawShrapnelSlash(ctx, l2 * 0.35, -calfBulge * 0.3, l2 * 0.52, -calfBulge * 0.1, 0.7, t1 * 0.75);
    }
    if (t2 > 0) {
      drawShrapnelSlash(ctx, 0.5, -calfBulge * 0.2, 2.5, calfBulge * 0.1, 0.8, t2 * 0.8);
      drawBloodSoak(ctx, 1.5, 0.0, 2.2, 1.8, t2 * 0.7);
      drawBloodTrickle(ctx, l2 * 0.45, -calfBulge * 0.2, 4.5, l2 * 0.15, 0.75, t2);
    }
    if (t3 > 0) {
      const bShinBackX = l2 * 0.50;
      drawBulletPuncture(ctx, bShinBackX, 0.0, 1.15, t3);
      drawBloodSoak(ctx, bShinBackX, 0.0, 3.4, 2.2, t3 * 0.8);
    }
  }
}
