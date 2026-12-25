// =========================================================================
// PLAYER/LIMBS/ARMS.JS - RENDEROWANIE RAMION 2.5D IK I DLONI TAKTYCZNEJ
// =========================================================================

import { DEFAULT_VISUALS } from '../hair.js';
import { isSleeveless, isLongSleeve, getCamoType, getCamoPattern, drawCamoSplotches, getTorsoPalette } from '../torso.js';
import { drawHandheldMolotov } from '../../weapons/molotov.js';
import {
  drawJuggernautUpperArmArmor,
  drawJuggernautForearmArmor
} from '../juggernaut.js';
import { drawHandheldGrenade, drawHandheldTomahawk } from './equipment.js';
import { drawHandheldTacticalFlare } from '../../killstreaks/tacticalFlare.js';
import { drawUpperArmWounds, drawForearmWounds } from './wounds.js';
import { drawCostumeUpperArm, drawCostumeForearm } from '../renderer/costumes.js';

const _ARM_GRAD_CAP = 24;
const _armGradCaches = new WeakMap();

function getCachedArmGrad(ctx, tag, x0, y0, x1, y1, s1, c0, c1, c2, s2 = -1, c3 = null) {
  const rx0 = Math.round(x0 * 10) * 0.1;
  const ry0 = Math.round(y0 * 10) * 0.1;
  const rx1 = Math.round(x1 * 10) * 0.1;
  const ry1 = Math.round(y1 * 10) * 0.1;
  let cache = _armGradCaches.get(ctx);
  if (!cache) {
    cache = { slots: [], cursor: 0 };
    _armGradCaches.set(ctx, cache);
  }
  const slots = cache.slots;
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (
      s.tag === tag &&
      s.x0 === rx0 && s.y0 === ry0 && s.x1 === rx1 && s.y1 === ry1 &&
      s.s1 === s1 && s.s2 === s2 &&
      s.c0 === c0 && s.c1 === c1 && s.c2 === c2 && s.c3 === c3
    ) {
      return s.grad;
    }
  }
  const grad = ctx.createLinearGradient(rx0, ry0, rx1, ry1);
  grad.addColorStop(0.0, c0);
  grad.addColorStop(s1, c1);
  if (s2 >= 0 && c3 !== null) {
    grad.addColorStop(s2, c2);
    grad.addColorStop(1.0, c3);
  } else {
    grad.addColorStop(1.0, c2);
  }
  const entry = { tag, x0: rx0, y0: ry0, x1: rx1, y1: ry1, s1, s2, c0, c1, c2, c3, grad };
  if (slots.length < _ARM_GRAD_CAP) {
    slots.push(entry);
  } else {
    slots[cache.cursor] = entry;
    cache.cursor = (cache.cursor + 1) % _ARM_GRAD_CAP;
  }
  return grad;
}

/**
 * Renderuje anatomiczna, taktyczna dlon bojowa w rekawicy taktycznej z protektorem kostek
 */
export function drawTacticalHand(ctx, foreLen, wristR, isFront, muscle, isSculpted, v, playerRef = null) {
  const isFemaleHand = !(Boolean((playerRef && playerRef.isZombie) || (v && v.isZombieVisuals))) && Boolean(v?.isFemale || v?.gender === 'female' || playerRef?.gender === 'female');
  const handScale = (isFront ? 1.0 : 0.88) * (isSculpted ? Math.max(1.0, muscle * 0.95) : muscle) * (isFemaleHand ? 0.90 : 1.0);
  const hX = foreLen - 0.4;
  const isZombieHand = Boolean((playerRef && playerRef.isZombie) || (v && v.isZombieVisuals));
  const useGloves = !isZombieHand && (v.hasTacticalGloves !== false);
  const gloveCol0 = v.gloveColor || '#18181b';
  const gloveCol1 = '#27272a';
  const gloveCol2 = '#3f3f46';

  // 1. MANKIET REKAWICY / PASEK Z RZEPEM VELCRO (Cuff & Wrist Strap)
  if (useGloves) {
    const cuffW = 2.2 * handScale;
    const cuffH = wristR * 1.12;
    ctx.fillStyle = gloveCol0;
    ctx.beginPath();
    ctx.rect(hX - 0.8, -cuffH, cuffW, cuffH * 2);
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Pasek z rzepem Velcro na nadgarstku (Wrist Cinch Strap)
    ctx.fillStyle = '#3f3f46';
    ctx.fillRect(hX - 0.4, -cuffH * 0.7, 1.2, cuffH * 1.4);
    ctx.fillStyle = '#71717a';
    ctx.fillRect(hX + 0.4, -cuffH * 0.35, 0.6, cuffH * 0.7);
  }

  // 2. GLOWNA BRYLA DLONI / SRODRECZE (Metacarpus & Palm)
  const palmLen = 4.8 * handScale;
  const palmTop = -2.4 * handScale;
  const palmBottom = 2.2 * handScale;

  let palmFill;
  if (isZombieHand) {
    palmFill = isFront ? (v.skinMid || '#b6ceb0') : (v.skinBack || '#8ea888');
  } else {
    if (useGloves) {
      palmFill = getCachedArmGrad(
        ctx, 1, hX, palmTop, hX + palmLen, palmBottom, 0.4,
        isFront ? gloveCol1 : gloveCol0,
        isFront ? gloveCol2 : gloveCol1,
        isFront ? gloveCol1 : gloveCol0,
        0.85,
        '#09090b'
      );
    } else {
      palmFill = getCachedArmGrad(
        ctx, 2, hX, palmTop, hX + palmLen, palmBottom, 0.55,
        isFront ? v.skinLight : v.skinMid,
        isFront ? v.skinMid : v.skinBack,
        v.skinDark
      );
    }
  }

  // Anatomiczny profil dloni w chwycie bojowym
  ctx.beginPath();
  ctx.moveTo(hX + 0.8, palmTop * 0.85);
  ctx.lineTo(hX + palmLen * 0.65, palmTop * 1.15);
  ctx.lineTo(hX + palmLen, palmTop * 0.55);
  ctx.lineTo(hX + palmLen + 1.2, 0.0);
  ctx.lineTo(hX + palmLen * 0.95, palmBottom * 0.65);
  ctx.lineTo(hX + palmLen * 0.75, palmBottom * 0.95);
  ctx.lineTo(hX + palmLen * 0.35, palmBottom);
  ctx.lineTo(hX + 0.8, palmBottom * 0.75);
  ctx.closePath();
  ctx.fillStyle = palmFill;
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  // 3. PROTEKTOR KOSTEK (Tactical Knuckle Guard)
  if (useGloves) {
    const kX = hX + palmLen * 0.35;
    const kW = palmLen * 0.42;
    const kH = Math.abs(palmTop) * 1.2;

    ctx.fillStyle = '#27272a';
    ctx.beginPath();
    ctx.moveTo(kX, -kH * 0.75);
    ctx.quadraticCurveTo(kX + kW * 0.5, -kH * 1.05, kX + kW, -kH * 0.6);
    ctx.lineTo(kX + kW * 0.85, 0.2);
    ctx.lineTo(kX + kW * 0.15, 0.0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.fillStyle = '#71717a';
    for (let i = 0; i < 3; i++) {
      const segX = kX + 0.4 + i * (kW * 0.28);
      const segY = -kH * 0.65 + i * 0.2;
      ctx.fillRect(segX, segY, 0.9, 1.6);
    }
  }

  // 4. KCIUK TAKTYCZNY (Tactical Thumb)
  const thumbBaseX = hX + palmLen * 0.20;
  const thumbTipX = hX + palmLen * 0.72;
  const thumbColor = useGloves ? gloveCol1 : (isFront ? v.skinMid : v.skinBack);

  ctx.beginPath();
  ctx.moveTo(thumbBaseX, -0.6 * handScale);
  ctx.quadraticCurveTo(hX + palmLen * 0.45, -1.8 * handScale, thumbTipX, -0.4 * handScale);
  ctx.lineTo(hX + palmLen * 0.60, 0.8 * handScale);
  ctx.lineTo(thumbBaseX + 0.4, 0.3 * handScale);
  ctx.closePath();
  ctx.fillStyle = thumbColor;
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 0.85;
  ctx.stroke();

  if (useGloves) {
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(thumbTipX - 0.6, -0.2 * handScale, 0.8 * handScale, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. SEGMENTY ZGIETYCH PALCOW (Fingers in Grip / Zombie Claws)
  const isReachingZombie = Boolean((playerRef?.isZombie || v?.isZombieVisuals) && !playerRef?.isCrawling && (playerRef?.reachBlend > 0.05));
  const clawExtend = isReachingZombie ? (Math.min(1.0, playerRef.reachBlend) * 1.4) : 0;

  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(hX + palmLen * 0.75, -0.2);
  ctx.lineTo(hX + palmLen + 0.8 + clawExtend, -0.2);
  ctx.moveTo(hX + palmLen * 0.70, 0.8);
  ctx.lineTo(hX + palmLen + 0.4 + clawExtend, 0.8);
  ctx.moveTo(hX + palmLen * 0.55, 1.6);
  ctx.lineTo(hX + palmLen * 0.85 + clawExtend, 1.6);
  ctx.stroke();

  ctx.fillStyle = useGloves ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.4)';
  ctx.fillRect(hX + palmLen * 0.8, -0.8, 1.4, 0.6);

  // Krew na szponach i dloniach zombie (wyszarpane szpony w pozycji siegania ku ofierze)
  if (isZombieHand) {
    const clawReachExtra = isReachingZombie ? (Math.min(1.0, playerRef.reachBlend) * 1.6) : 0;
    const clawR = (2.4 + (isReachingZombie ? playerRef.reachBlend * 0.6 : 0)) * handScale;
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.arc(hX + palmLen + 0.6 + clawReachExtra, 0.4, clawR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(hX + palmLen + 1.2 + clawReachExtra, 0.2, clawR * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Renderuje cale ramie (bark, biceps, rekaw, lokiec, przedramie, rekawica, przedmioty w dloni)
 */
export function renderArm(ctx, shX, shY, swingAngle, elbowAngle, facing, upperCol, foreCol, isFront, visuals, armUpperLen = 14, armForeLen = 13, playerRef = null) {
  const v = visuals || DEFAULT_VISUALS;
  const isZombie = Boolean((playerRef && playerRef.isZombie) || (v && v.isZombieVisuals));
  const isFemale = !isZombie && Boolean(v.isFemale || v.gender === 'female' || playerRef?.gender === 'female');
  const upperLen = armUpperLen || 14;
  const foreLen = armForeLen || 13;
  const baseMuscle = (v.muscleMult || 1.0) * (isFemale ? 0.76 : 1.0);
  const isJuggernaut = Boolean(playerRef && playerRef.isJuggernaut && !isZombie);
  const muscle = isJuggernaut ? Math.max(baseMuscle * 1.28, 1.38) : baseMuscle;
  const isSculpted = !!v.sculptedMuscles && !isFemale;

  const armMaxHp = playerRef ? (playerRef.maxHp || 100) : 100;
  const armCurHp = playerRef ? Math.max(0, playerRef.hp ?? 100) : armMaxHp;
  const armDmgRatio = (playerRef && (playerRef.isDead || playerRef.isZombie)) ? 1.0 : Math.max(0, Math.min(1.0, 1.0 - (armCurHp / armMaxHp)));

  let elbowX = shX + Math.sin(swingAngle) * upperLen * facing;
  let elbowY = shY + Math.cos(swingAngle) * upperLen;

  const forearmAngle = swingAngle + elbowAngle;
  let wristX = elbowX + Math.sin(forearmAngle) * foreLen * facing;
  let wristY = elbowY + Math.cos(forearmAngle) * foreLen;

  // W pozycji lezacej (PRONE) lokiec opiera sie stabilnie na podlozu i nie zapada sie pod grunt
  if (playerRef && playerRef.isProne && !playerRef.isDead) {
    const proneColH = playerRef.hitboxHeight || 26;
    const proneFloorY = (typeof playerRef.currentGroundY === 'number')
      ? (playerRef.currentGroundY - 2.0)
      : ((playerRef.groundY || (playerRef.y + proneColH)) - 2.0);
    if (elbowY > proneFloorY) {
      elbowY = proneFloorY;
    }
    if (wristY > proneFloorY) {
      wristY = proneFloorY;
    }
  }

  const armDir = Math.atan2(elbowY - shY, elbowX - shX);
  const foreDir = Math.atan2(wristY - elbowY, wristX - elbowX);

  ctx.save();
  ctx.translate(shX, shY);
  ctx.rotate(armDir);

  const activeCostumeId = (!isZombie && v && v.costumeSkin) ? v.costumeSkin : null;
  const armHalfH = 2.8 * muscle;

  if (activeCostumeId) {
    drawCostumeUpperArm(ctx, upperLen, muscle, isFront, activeCostumeId);
  } else {
  const isSleevelessArm = isSleeveless(v.torsoStyle) || (Boolean(v.sleeveless) && !v.torsoStyle);
  const isLong = !isZombie && !isSleevelessArm && isLongSleeve(v.torsoStyle);
  const camoType = getCamoType(v.torsoStyle);
  const pal = getTorsoPalette(v.torsoColor || upperCol || v.armColorFront);

  const sleeveMult = (typeof v.sleeveLengthMult === 'number' && v.sleeveLengthMult > 0) ? v.sleeveLengthMult : 1.0;
  const sleeveLen = isSleevelessArm ? 0 : (isLong ? upperLen * 1.04 : (upperLen * 0.58 * sleeveMult));
  const sleeveHalfH = 3.9 * muscle;

  const deltoidW = armHalfH * (isSculpted ? 1.48 : 1.32);
  const deltoidLen = upperLen * (isSculpted ? 0.48 : 0.42);
  const deltoidColor = isFront ? (v.skinMid || '#b6ceb0') : (v.skinBack || '#8ea888');

  // 1. Odsloniety bark i biceps (rysowane pod rekawem, aby mankiet krotkiego rekawa czysto przykrywal skore)
  if (!isLong) {
    if (isSleevelessArm) {
      ctx.beginPath();
      ctx.arc(0, 0, deltoidW * 0.92, Math.PI * 0.5, -Math.PI * 0.5, false);
      ctx.quadraticCurveTo(deltoidLen * 0.55, -deltoidW * 0.92, deltoidLen, -armHalfH * 0.65);
      ctx.lineTo(deltoidLen, armHalfH * 0.65);
      ctx.quadraticCurveTo(deltoidLen * 0.55, deltoidW * 0.92, 0, deltoidW * 0.92);
      ctx.closePath();
      ctx.fillStyle = deltoidColor;
      ctx.fill();

      if (isSculpted) {
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.20)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(deltoidLen * 0.15, -deltoidW * 0.55);
        ctx.quadraticCurveTo(deltoidLen * 0.52, -deltoidW * 0.22, deltoidLen * 0.85, 0);
        ctx.stroke();
      }
    }

    let bicepFill;
    if (isZombie) {
      bicepFill = isFront ? (v.skinMid || '#b6ceb0') : (v.skinBack || '#8ea888');
    } else {
      if (isFront) {
        bicepFill = getCachedArmGrad(
          ctx, 3, 0, -armHalfH * 1.4, 0, armHalfH * 1.4, 0.35,
          v.skinLight, v.skinMid, v.skinDark, 0.85, '#78350f'
        );
      } else {
        bicepFill = getCachedArmGrad(
          ctx, 4, 0, -armHalfH * 1.4, 0, armHalfH * 1.4, 0.4,
          v.skinMid, v.skinBack, v.skinDark
        );
      }
    }

    ctx.beginPath();
    if (isSculpted) {
      if (isSleevelessArm) {
        const startX = deltoidLen * 0.35;
        ctx.moveTo(startX, -armHalfH * 1.05);
        ctx.quadraticCurveTo(upperLen * 0.35, -armHalfH * 1.55, upperLen * 0.65, -armHalfH * 1.25);
        ctx.lineTo(upperLen, -armHalfH * 0.75);
        ctx.lineTo(upperLen, armHalfH * 0.65);
        ctx.quadraticCurveTo(upperLen * 0.55, armHalfH * 1.60, upperLen * 0.25, armHalfH * 1.15);
        ctx.quadraticCurveTo(startX, armHalfH * 0.95, startX, -armHalfH * 1.05);
      } else {
        const startX = sleeveLen * 0.72;
        const midX1 = startX + (upperLen - startX) * 0.38;
        const midX2 = startX + (upperLen - startX) * 0.68;
        ctx.moveTo(startX, -armHalfH * 0.95);
        ctx.quadraticCurveTo(midX1, -armHalfH * 1.38, midX2, -armHalfH * 1.18);
        ctx.lineTo(upperLen, -armHalfH * 0.75);
        ctx.lineTo(upperLen, armHalfH * 0.65);
        ctx.quadraticCurveTo(midX2, armHalfH * 1.38, midX1, armHalfH * 1.08);
        ctx.quadraticCurveTo(startX, armHalfH * 0.90, startX, -armHalfH * 0.95);
      }
    } else {
      const startX = isSleevelessArm ? 0 : sleeveLen * 0.85;
      const bareLen = upperLen - startX + 1.2;
      if (ctx.roundRect) ctx.roundRect(startX, -armHalfH, bareLen, armHalfH * 2, 2);
      else ctx.rect(startX, -armHalfH, bareLen, armHalfH * 2);
    }
    ctx.closePath();
    ctx.fillStyle = bicepFill;
    ctx.fill();

    if (isSculpted) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      const creaseStartX = isSleevelessArm ? (upperLen * 0.38) : Math.max(sleeveLen + 0.6, upperLen * 0.60);
      ctx.moveTo(creaseStartX, -armHalfH * 0.2);
      ctx.quadraticCurveTo((creaseStartX + upperLen * 0.82) * 0.5, 0, upperLen * 0.82, armHalfH * 0.2);
      ctx.stroke();
    }
  }

  // 2. Rekaw koszulki / bluzy (krotki lub dlugi - rysowany na wierzchu ramienia)
  if (!isSleevelessArm && sleeveLen > 0) {
    let sleeveFill;
    if (isZombie) {
      sleeveFill = pal.base || '#27272a';
    } else {
      sleeveFill = getCachedArmGrad(ctx, 5, 0, -deltoidW, 0, deltoidW, 0.45, pal.light, pal.base, pal.dark);
    }

    const traceSleeve = () => {
      ctx.beginPath();
      ctx.arc(0, 0, sleeveHalfH * 0.92, Math.PI * 0.5, -Math.PI * 0.5, false);
      ctx.bezierCurveTo(
        sleeveLen * 0.28, -sleeveHalfH * 1.02,
        sleeveLen * 0.65, -sleeveHalfH * 1.06,
        sleeveLen, -sleeveHalfH * 0.94
      );
      ctx.quadraticCurveTo(sleeveLen + 0.9, 0, sleeveLen - 0.3, sleeveHalfH * 0.98);
      ctx.bezierCurveTo(
        sleeveLen * 0.62, sleeveHalfH * 1.06,
        sleeveLen * 0.28, sleeveHalfH * 0.96,
        0, sleeveHalfH * 0.92
      );
      ctx.closePath();
    };

    traceSleeve();

    if (camoType) {
      const pat = getCamoPattern(camoType, ctx);
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fill();
      } else {
        ctx.save();
        ctx.clip();
        drawCamoSplotches(ctx, camoType, -1, -sleeveHalfH * 1.05, sleeveLen, sleeveHalfH * 1.05);
        ctx.restore();
        traceSleeve();
      }
    } else {
      ctx.fillStyle = sleeveFill;
      ctx.fill();
    }

    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    if (!isLong) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(sleeveLen - 1.5, -sleeveHalfH * 0.92);
      ctx.quadraticCurveTo(sleeveLen - 0.7, 0, sleeveLen - 1.7, sleeveHalfH * 0.94);
      ctx.stroke();
    }

    // Faldy napiecia materialu pod pacha i w zgieciu ramienia
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.30)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(sleeveLen * 0.18, sleeveHalfH * 0.65);
    ctx.quadraticCurveTo(sleeveLen * 0.45, sleeveHalfH * 0.15, sleeveLen * 0.72, -sleeveHalfH * 0.20);
    ctx.moveTo(sleeveLen * 0.35, sleeveHalfH * 0.78);
    ctx.quadraticCurveTo(sleeveLen * 0.58, sleeveHalfH * 0.38, sleeveLen * 0.82, sleeveHalfH * 0.12);
    ctx.stroke();

    // Subtelny blask na grzbiecie faldy rekawa
    ctx.strokeStyle = isFront ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(sleeveLen * 0.15, -sleeveHalfH * 0.55);
    ctx.quadraticCurveTo(sleeveLen * 0.50, -sleeveHalfH * 0.65, sleeveLen * 0.85, -sleeveHalfH * 0.45);
    ctx.stroke();
  }
  }

  // Rany i slady krwi na ramieniu / bicepsie
  drawUpperArmWounds(ctx, upperLen, armHalfH, armDmgRatio, isFront);

  if (isJuggernaut) {
    drawJuggernautUpperArmArmor(ctx, upperLen, armHalfH, isFront);
  }

  ctx.restore();

  ctx.save();
  ctx.translate(elbowX, elbowY);
  ctx.rotate(foreDir);

  const elbowR = 2.9 * muscle;
  const wristR = 1.9 * (isSculpted ? Math.max(1.1, muscle * 0.85) : muscle);

  if (activeCostumeId) {
    drawCostumeForearm(ctx, foreLen, elbowR, wristR, isFront, activeCostumeId);
  } else {
  const isSleevelessFore = isSleeveless(v.torsoStyle) || (Boolean(v.sleeveless) && !v.torsoStyle);
  const isLong = !isZombie && !isSleevelessFore && isLongSleeve(v.torsoStyle);
  const camoType = getCamoType(v.torsoStyle);
  const pal = getTorsoPalette(v.torsoColor || upperCol || v.armColorFront);

  if (isLong) {
    // 1. Lokiec w bluzie bojowej
    const elbowCol = camoType ? (camoType === 'light' ? '#7a8c6a' : '#2f3b2f') : pal.dark;
    ctx.beginPath();
    ctx.arc(0, 0, elbowR * 0.85, 0, Math.PI * 2);
    ctx.fillStyle = elbowCol;
    ctx.fill();

    // 2. Dlugi rekaw przedramienia z mankietem
    const traceForeSleeve = () => {
      ctx.beginPath();
      ctx.moveTo(0, -elbowR);
      ctx.lineTo(foreLen * 0.82, -wristR * 1.05);
      ctx.lineTo(foreLen * 0.82, wristR * 1.05);
      ctx.lineTo(0, elbowR);
      ctx.closePath();
    };

    traceForeSleeve();

    if (camoType) {
      const pat = getCamoPattern(camoType, ctx);
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fill();
      } else {
        ctx.save();
        ctx.clip();
        drawCamoSplotches(ctx, camoType, 0, -elbowR * 1.02, foreLen * 0.82, elbowR * 1.02);
        ctx.restore();
        traceForeSleeve();
      }
    } else {
      if (isZombie) {
        ctx.fillStyle = pal.base || '#27272a';
      } else {
        ctx.fillStyle = getCachedArmGrad(ctx, 6, 0, -elbowR, 0, elbowR, 0.5, pal.light, pal.base, pal.dark);
      }
      ctx.fill();
    }
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // 3. Wzmocniona lata ochronna na lokciu (Tactical Elbow Pad)
    const patchCol = camoType === 'light' ? '#42372d' : (camoType === 'dark' ? '#090c09' : pal.dark);
    ctx.fillStyle = patchCol;
    ctx.beginPath();
    ctx.ellipse(foreLen * 0.16, 0, elbowR * 0.75, elbowR * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 0.65;
    ctx.stroke();

    // Szew mankietu nad rekawica
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(foreLen * 0.76, -wristR * 1.02);
    ctx.lineTo(foreLen * 0.76, wristR * 1.02);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, elbowR * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = isFront ? (v.skinMid || '#b6ceb0') : (v.skinBack || '#8ea888');
    ctx.fill();

    let forearmFill;
    if (isZombie) {
      forearmFill = isFront ? (v.skinMid || '#b6ceb0') : (v.skinBack || '#8ea888');
    } else {
      if (isFront) {
        forearmFill = getCachedArmGrad(ctx, 7, 0, -elbowR * 1.4, 0, elbowR * 1.4, 0.35, v.skinLight, v.skinMid, v.skinDark);
      } else {
        forearmFill = getCachedArmGrad(ctx, 8, 0, -elbowR * 1.4, 0, elbowR * 1.4, 0.4, v.skinMid, v.skinBack, v.skinDark);
      }
    }

    ctx.beginPath();
    if (isSculpted) {
      ctx.moveTo(0, -elbowR * 0.85);
      ctx.quadraticCurveTo(foreLen * 0.28, -elbowR * 1.45, foreLen * 0.65, -wristR * 1.15);
      ctx.lineTo(foreLen * 0.85, -wristR);
      ctx.lineTo(foreLen * 0.85, wristR);
      ctx.quadraticCurveTo(foreLen * 0.35, elbowR * 1.25, 0, elbowR * 0.85);
    } else {
      ctx.moveTo(0, -elbowR);
      ctx.lineTo(foreLen * 0.78, -wristR);
      ctx.lineTo(foreLen * 0.78, wristR);
      ctx.lineTo(0, elbowR);
    }
    ctx.closePath();
    ctx.fillStyle = forearmFill;
    ctx.fill();

    if (isZombie) {
      ctx.strokeStyle = isFront ? '#d8ead2' : '#a7c0a1';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -elbowR * 0.75);
      ctx.lineTo(foreLen * 0.78, -wristR * 0.95);
      ctx.stroke();
    }
  }

  if (isSculpted) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(foreLen * 0.20, -elbowR * 0.3);
    ctx.lineTo(foreLen * 0.60, -wristR * 0.2);
    ctx.stroke();
  }

  if (isFront && v.hasWristband) {
    const bandX = foreLen * 0.52;
    const bandW = 4.0;
    ctx.fillStyle = v.wristbandColor;
    ctx.fillRect(bandX, -wristR - 0.5, bandW, (wristR + 0.5) * 2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(bandX, -wristR - 0.5, bandW, (wristR + 0.5) * 2);
  }
  }

  if (isJuggernaut) {
    drawJuggernautForearmArmor(ctx, foreLen, elbowR, wristR, isFront);
  }

  // DLON BOJOWA W REKAWICY TAKTYCZNEJ
  drawTacticalHand(ctx, foreLen, wristR, isFront, muscle, isSculpted, v, playerRef);

  const hasHeldThrowable = !!(isFront && visuals && (visuals.heldFlareType || visuals.heldGrenade || visuals.heldTomahawk));
  if (hasHeldThrowable) {
    const gripX = foreLen + 2.0;
    const gripY = 0.2 * (facing < 0 ? -1 : 1);
    if (visuals.heldFlareType) {
      drawHandheldTacticalFlare(ctx, gripX, gripY, 1.0, facing, visuals.heldFlareType);
    } else if (visuals.heldGrenade) {
      if (visuals.throwType === 'MOLOTOV') {
        drawHandheldMolotov(ctx, gripX, gripY, 1.0, facing, foreDir);
      } else {
        drawHandheldGrenade(ctx, gripX, gripY, 1.0, visuals.grenadeCookRatio || 0, facing);
      }
    } else if (visuals.heldTomahawk) {
      drawHandheldTomahawk(ctx, gripX, gripY, 1.0, facing);
    }

    // Zacisniete palce rekawicy i kciuk obejmujace chwytany przedmiot od przodu
    const useGloves = !(Boolean((playerRef && playerRef.isZombie) || (v && v.isZombieVisuals))) && (v.hasTacticalGloves !== false);
    const wrapBase = useGloves ? (v.gloveColor || '#18181b') : (v.skinMid || '#d4a373');
    const wrapHi = useGloves ? '#3f3f46' : (v.skinLight || '#e6b89c');
    const hScale = (isSculpted ? Math.max(1.0, muscle * 0.95) : muscle);
    const fDir = (facing < 0 ? -1 : 1);

    ctx.save();
    ctx.translate(gripX, 0);
    ctx.scale(hScale, hScale * fDir);
    ctx.fillStyle = wrapBase;
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(-0.8, -1.2, 3.0, 2.8, 1.1);
    } else {
      ctx.rect(-0.8, -1.2, 3.0, 2.8);
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = wrapHi;
    ctx.beginPath();
    ctx.ellipse(0.4, -1.5, 1.45, 0.75, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Rany i rozciecia na przedramieniu i dloni
  drawForearmWounds(ctx, foreLen, wristR, armDmgRatio, isFront);

  ctx.restore();
}
