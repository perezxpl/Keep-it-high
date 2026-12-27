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

const _ARM_OUTLINE = '#0c1117';
const _ARM_SEAM = 'rgba(10, 14, 20, 0.50)';
const _ARM_CEL_SHADE = 'rgba(5, 8, 14, 0.22)';
const _ARM_BACK_DIM = 'rgba(4, 7, 12, 0.21)';

/**
 * Renderuje anatomiczna, taktyczna dlon bojowa w rekawicy taktycznej z protektorem kostek
 */
export function drawTacticalHand(ctx, foreLen, wristR, isFront, muscle, isSculpted, v, playerRef = null, facing = 1) {
  const isZombieHand = Boolean((playerRef && playerRef.isZombie) || (v && v.isZombieVisuals));
  const isFemaleHand = !isZombieHand && Boolean(v?.isFemale || v?.gender === 'female' || playerRef?.gender === 'female');
  const handScale = (isFront ? 1.0 : 0.88) * (isSculpted ? Math.max(1.0, muscle * 0.95) : muscle) * (isFemaleHand ? 0.90 : 1.0);
  const hX = foreLen - 0.4;
  const fY = (facing < 0 ? -1 : 1); // +1 dla facing=+1 (-Y gora), -1 dla facing=-1 (+Y gora)
  const useGloves = !isZombieHand && (v.hasTacticalGloves !== false);
  const gloveBase = v.gloveColor || '#1c232e';
  const glovePanel = '#262f3b';

  // 1. MANKIET REKAWICY / PASEK Z RZEPEM VELCRO (Cuff & Wrist Strap)
  if (useGloves) {
    const cuffW = 2.35 * handScale;
    const cuffH = wristR * 1.16;
    ctx.fillStyle = '#181e26';
    ctx.fillRect(hX - 0.95, -cuffH, cuffW, cuffH * 2);
    ctx.fillStyle = glovePanel;
    ctx.fillRect(hX - 0.5, -cuffH * 0.72, 1.25, cuffH * 1.44);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(hX + 0.35, -cuffH * 0.35, 0.55, cuffH * 0.7);
    ctx.strokeStyle = _ARM_OUTLINE;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(hX - 0.95, -cuffH, cuffW, cuffH * 2);
  }

  // 2. GLOWNA BRYLA DLONI / SRODRECZE (Metacarpus & Palm, ZERO gradientow)
  const palmLen = 4.9 * handScale;
  const palmTop = -2.45 * handScale * fY;
  const palmBot = 2.2 * handScale * fY;

  const tracePalm = () => {
    ctx.beginPath();
    ctx.moveTo(hX + 0.7, palmTop * 0.85);
    ctx.lineTo(hX + palmLen * 0.65, palmTop * 1.12);
    ctx.lineTo(hX + palmLen, palmTop * 0.52);
    ctx.lineTo(hX + palmLen + 1.2, 0.0);
    ctx.lineTo(hX + palmLen * 0.95, palmBot * 0.65);
    ctx.lineTo(hX + palmLen * 0.75, palmBot * 0.95);
    ctx.lineTo(hX + palmLen * 0.35, palmBot);
    ctx.lineTo(hX + 0.7, palmBot * 0.75);
    ctx.closePath();
  };

  tracePalm();
  if (isZombieHand) {
    ctx.fillStyle = isFront ? (v.skinMid || '#b6ceb0') : (v.skinBack || '#8ea888');
  } else if (useGloves) {
    ctx.fillStyle = gloveBase;
  } else {
    ctx.fillStyle = isFront ? (v.skinMid || '#f5b078') : (v.skinBack || '#de935e');
  }
  ctx.fill();

  // Cel-shading po spodniej stronie dloni
  ctx.fillStyle = _ARM_CEL_SHADE;
  ctx.beginPath();
  ctx.moveTo(hX + 0.7, 0.1 * fY);
  ctx.lineTo(hX + palmLen + 0.9, 0.0);
  ctx.lineTo(hX + palmLen * 0.95, palmBot * 0.65);
  ctx.lineTo(hX + palmLen * 0.75, palmBot * 0.95);
  ctx.lineTo(hX + palmLen * 0.35, palmBot);
  ctx.lineTo(hX + 0.7, palmBot * 0.75);
  ctx.closePath();
  ctx.fill();

  tracePalm();
  ctx.strokeStyle = _ARM_OUTLINE;
  ctx.lineWidth = isFront ? 1.45 : 1.3;
  ctx.stroke();

  // 3. PROTEKTOR KOSTEK (Tactical Knuckle Guard - zawsze po grzbietowej stronie)
  if (useGloves) {
    const kX = hX + palmLen * 0.32;
    const kW = palmLen * 0.45;
    const kH = 2.85 * handScale * fY;

    ctx.fillStyle = glovePanel;
    ctx.beginPath();
    ctx.moveTo(kX, -kH * 0.78);
    ctx.quadraticCurveTo(kX + kW * 0.5, -kH * 1.06, kX + kW, -kH * 0.58);
    ctx.lineTo(kX + kW * 0.85, 0.18 * fY);
    ctx.lineTo(kX + kW * 0.15, 0.0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = _ARM_OUTLINE;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // 3 wyraziste przetloczenia kostek + blik
    ctx.fillStyle = isFront ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.10)';
    for (let i = 0; i < 3; i++) {
      const segX = kX + 0.35 + i * (kW * 0.29);
      const segY = fY > 0 ? (-Math.abs(kH) * 0.72 + i * 0.18) : (Math.abs(kH) * 0.28 - i * 0.18);
      ctx.fillRect(segX, segY, 0.9, 1.35);
    }
  }

  // 4. KCIUK TAKTYCZNY (Tactical Thumb)
  const thumbBaseX = hX + palmLen * 0.20;
  const thumbTipX = hX + palmLen * 0.72;
  const thumbColor = useGloves ? '#262f3b' : (isFront ? (v.skinMid || '#f5b078') : (v.skinBack || '#de935e'));

  ctx.beginPath();
  ctx.moveTo(thumbBaseX, -0.6 * handScale * fY);
  ctx.quadraticCurveTo(hX + palmLen * 0.45, -1.85 * handScale * fY, thumbTipX, -0.4 * handScale * fY);
  ctx.lineTo(hX + palmLen * 0.60, 0.8 * handScale * fY);
  ctx.lineTo(thumbBaseX + 0.4, 0.3 * handScale * fY);
  ctx.closePath();
  ctx.fillStyle = thumbColor;
  ctx.fill();
  ctx.strokeStyle = _ARM_OUTLINE;
  ctx.lineWidth = 0.95;
  ctx.stroke();

  if (useGloves) {
    ctx.fillStyle = '#181e26';
    ctx.beginPath();
    ctx.arc(thumbTipX - 0.6, -0.2 * handScale * fY, 0.75 * handScale, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. SEGMENTY ZGIETYCH PALCOW (Fingers in Grip / Zombie Claws)
  const isReachingZombie = Boolean((playerRef?.isZombie || v?.isZombieVisuals) && !playerRef?.isCrawling && (playerRef?.reachBlend > 0.05));
  const clawExtend = isReachingZombie ? (Math.min(1.0, playerRef.reachBlend) * 1.4) : 0;

  ctx.strokeStyle = _ARM_OUTLINE;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(hX + palmLen * 0.72, -0.2 * fY);
  ctx.lineTo(hX + palmLen + 0.85 + clawExtend, -0.2 * fY);
  ctx.moveTo(hX + palmLen * 0.68, 0.8 * fY);
  ctx.lineTo(hX + palmLen + 0.45 + clawExtend, 0.8 * fY);
  ctx.moveTo(hX + palmLen * 0.54, 1.55 * fY);
  ctx.lineTo(hX + palmLen * 0.85 + clawExtend, 1.55 * fY);
  ctx.stroke();

  if (!isFront) {
    tracePalm();
    ctx.fillStyle = _ARM_BACK_DIM;
    ctx.fill();
  }

  // Krew na szponach i dloniach zombie
  if (isZombieHand) {
    const clawReachExtra = isReachingZombie ? (Math.min(1.0, playerRef.reachBlend) * 1.6) : 0;
    const clawR = (2.4 + (isReachingZombie ? playerRef.reachBlend * 0.6 : 0)) * handScale;
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.arc(hX + palmLen + 0.6 + clawReachExtra, 0.4 * fY, clawR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(hX + palmLen + 1.2 + clawReachExtra, 0.2 * fY, clawR * 0.65, 0, Math.PI * 2);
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
  // Kierunek oswietlenia w ukladzie ramienia: litSign = strona gorna/przednia, shadeSign = strona dolna/tylna
  const litSign = (facing < 0) ? 1 : -1;
  const shadeSign = -litSign;
  const outerArmLW = isFront ? 1.65 : 1.45;
  const armRimCol = isFront ? 'rgba(255, 255, 255, 0.15)' : 'rgba(255, 255, 255, 0.06)';

  ctx.save();
  ctx.translate(shX, shY);
  ctx.rotate(armDir);

  const activeCostumeId = (!isZombie && v && v.costumeSkin) ? v.costumeSkin : null;
  const armHalfH = 2.85 * muscle;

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
  const skinBase = isFront ? (v.skinMid || '#f5b078') : (v.skinBack || '#de935e');

  // 1. Odsloniety bark i biceps (zwezany ksztalt: szerszy bark/biceps -> smuklejszy lokiec)
  if (!isLong) {
    if (isSleevelessArm) {
      ctx.beginPath();
      ctx.arc(0, 0, deltoidW * 0.92, Math.PI * 0.5, -Math.PI * 0.5, false);
      ctx.quadraticCurveTo(deltoidLen * 0.55, -deltoidW * 0.92, deltoidLen, -armHalfH * 0.72);
      ctx.lineTo(deltoidLen, armHalfH * 0.72);
      ctx.quadraticCurveTo(deltoidLen * 0.55, deltoidW * 0.92, 0, deltoidW * 0.92);
      ctx.closePath();
      ctx.fillStyle = skinBase;
      ctx.fill();
    }

    const startX = isSleevelessArm ? (isSculpted ? deltoidLen * 0.35 : 0) : sleeveLen * 0.76;
    const elbowHalfH = armHalfH * 0.82;
    const traceBareUpper = () => {
      ctx.beginPath();
      if (isSculpted) {
        const midX1 = startX + (upperLen - startX) * 0.38;
        const midX2 = startX + (upperLen - startX) * 0.68;
        ctx.moveTo(startX, -armHalfH * 1.04);
        ctx.quadraticCurveTo(midX1, -armHalfH * 1.38, midX2, -armHalfH * 1.14);
        ctx.lineTo(upperLen, -elbowHalfH);
        ctx.lineTo(upperLen, elbowHalfH);
        ctx.quadraticCurveTo(midX2, armHalfH * 1.34, midX1, armHalfH * 1.08);
        ctx.quadraticCurveTo(startX, armHalfH * 0.96, startX, -armHalfH * 1.04);
      } else {
        const shoulderH = isSleevelessArm ? (armHalfH * 1.14) : (armHalfH * 1.02);
        const midX = startX + (upperLen - startX) * 0.45;
        ctx.moveTo(startX, -shoulderH);
        ctx.quadraticCurveTo(midX, -armHalfH * 1.08, upperLen, -elbowHalfH);
        ctx.lineTo(upperLen, elbowHalfH);
        ctx.quadraticCurveTo(midX, armHalfH * 1.06, startX, shoulderH);
      }
      ctx.closePath();
    };

    traceBareUpper();
    ctx.fillStyle = skinBase;
    ctx.fill();

    // Cel-shading po dolnej/tylnej stronie ramienia
    ctx.fillStyle = _ARM_CEL_SHADE;
    ctx.beginPath();
    ctx.moveTo(startX, shadeSign * 0.15);
    ctx.lineTo(upperLen, shadeSign * 0.15);
    ctx.lineTo(upperLen, shadeSign * elbowHalfH);
    ctx.quadraticCurveTo(startX + (upperLen - startX) * 0.45, shadeSign * armHalfH * 1.06, startX, shadeSign * armHalfH * 1.02);
    ctx.closePath();
    ctx.fill();

    if (!isFront) {
      traceBareUpper();
      ctx.fillStyle = _ARM_BACK_DIM;
      ctx.fill();
    }

    // Rim light po gornej/przedniej krawedzi bicepsa
    ctx.strokeStyle = armRimCol;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(startX + 1.0, litSign * armHalfH * 0.85);
    ctx.lineTo(upperLen - 0.8, litSign * elbowHalfH * 0.85);
    ctx.stroke();

    // Kontur zewnetrzny ramienia
    traceBareUpper();
    ctx.strokeStyle = _ARM_OUTLINE;
    ctx.lineWidth = outerArmLW - 0.1;
    ctx.stroke();

    if (isSculpted) {
      ctx.strokeStyle = 'rgba(10, 14, 20, 0.34)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      const creaseStartX = isSleevelessArm ? (upperLen * 0.38) : Math.max(sleeveLen + 0.6, upperLen * 0.60);
      ctx.moveTo(creaseStartX, -armHalfH * 0.18);
      ctx.quadraticCurveTo((creaseStartX + upperLen * 0.82) * 0.5, 0, upperLen * 0.82, armHalfH * 0.18);
      ctx.stroke();
    }
  }

  // 2. Rekaw koszulki / bluzy (zwezany od barku do mankietu, cel-shading + rim light)
  if (!isSleevelessArm && sleeveLen > 0) {
    const cuffHalfH = sleeveHalfH * (isLong ? 0.84 : 0.88);
    const traceSleeve = () => {
      ctx.beginPath();
      ctx.arc(0, 0, sleeveHalfH * 0.98, Math.PI * 0.5, -Math.PI * 0.5, false);
      ctx.bezierCurveTo(
        sleeveLen * 0.30, -sleeveHalfH * 1.04,
        sleeveLen * 0.68, -cuffHalfH * 1.04,
        sleeveLen, -cuffHalfH
      );
      ctx.quadraticCurveTo(sleeveLen + 0.7, 0, sleeveLen - 0.25, cuffHalfH);
      ctx.bezierCurveTo(
        sleeveLen * 0.65, cuffHalfH * 1.04,
        sleeveLen * 0.28, sleeveHalfH * 0.98,
        0, sleeveHalfH * 0.98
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
      ctx.fillStyle = pal.base || '#27272a';
      ctx.fill();
    }

    // Cel-shading po dolnej/tylnej stronie rekawa
    ctx.fillStyle = _ARM_CEL_SHADE;
    ctx.beginPath();
    ctx.moveTo(0, shadeSign * 0.2);
    ctx.lineTo(sleeveLen, shadeSign * 0.15);
    ctx.lineTo(sleeveLen - 0.25, shadeSign * cuffHalfH);
    ctx.bezierCurveTo(sleeveLen * 0.65, shadeSign * cuffHalfH * 1.04, sleeveLen * 0.28, shadeSign * sleeveHalfH * 0.98, 0, shadeSign * sleeveHalfH * 0.98);
    ctx.closePath();
    ctx.fill();

    if (!isFront) {
      traceSleeve();
      ctx.fillStyle = _ARM_BACK_DIM;
      ctx.fill();
    }

    // Rim light po gornej/przedniej stronie rekawa
    ctx.strokeStyle = armRimCol;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(sleeveLen * 0.12, litSign * sleeveHalfH * 0.80);
    ctx.quadraticCurveTo(sleeveLen * 0.52, litSign * sleeveHalfH * 0.82, sleeveLen - 0.8, litSign * cuffHalfH * 0.80);
    ctx.stroke();

    // Zewnetrzny kontur rekawa
    traceSleeve();
    ctx.strokeStyle = _ARM_OUTLINE;
    ctx.lineWidth = outerArmLW;
    ctx.stroke();

    // Cienkie wewnetrzne szwy mankietu i faldy
    ctx.strokeStyle = _ARM_SEAM;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    if (!isLong) {
      ctx.moveTo(sleeveLen - 1.5, -cuffHalfH * 0.92);
      ctx.quadraticCurveTo(sleeveLen - 0.8, 0, sleeveLen - 1.7, cuffHalfH * 0.94);
    }
    ctx.moveTo(sleeveLen * 0.20, shadeSign * sleeveHalfH * 0.58);
    ctx.quadraticCurveTo(sleeveLen * 0.48, shadeSign * sleeveHalfH * 0.12, sleeveLen * 0.74, litSign * sleeveHalfH * 0.18);
    ctx.stroke();
  }
  }

  // Rany i slady krwi na ramieniu / bicepsie
  drawUpperArmWounds(ctx, upperLen, armHalfH, armDmgRatio, isFront);

  if (isJuggernaut) {
    drawJuggernautUpperArmArmor(ctx, upperLen, armHalfH, isFront);
  }

  ctx.restore();

  // PRZEDRAMIE (zwezane od lokcia ku nadgarstkowi + cel-shading + rim light)
  ctx.save();
  ctx.translate(elbowX, elbowY);
  ctx.rotate(foreDir);

  const elbowR = 2.85 * muscle;
  const wristR = 1.82 * (isSculpted ? Math.max(1.08, muscle * 0.85) : muscle);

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

    // 2. Zwezany dlugi rekaw przedramienia z mankietem
    const traceForeSleeve = () => {
      ctx.beginPath();
      ctx.moveTo(0, -elbowR * 0.96);
      ctx.quadraticCurveTo(foreLen * 0.30, -elbowR * 0.92, foreLen * 0.82, -wristR * 1.02);
      ctx.lineTo(foreLen * 0.82, wristR * 1.02);
      ctx.quadraticCurveTo(foreLen * 0.30, elbowR * 0.92, 0, elbowR * 0.96);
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
      ctx.fillStyle = pal.base || '#27272a';
      ctx.fill();
    }

    // Cel-shading po dolnej/tylnej stronie przedramienia
    ctx.fillStyle = _ARM_CEL_SHADE;
    ctx.beginPath();
    ctx.moveTo(0, shadeSign * 0.15);
    ctx.lineTo(foreLen * 0.82, shadeSign * 0.12);
    ctx.lineTo(foreLen * 0.82, shadeSign * wristR * 1.02);
    ctx.quadraticCurveTo(foreLen * 0.30, shadeSign * elbowR * 0.92, 0, shadeSign * elbowR * 0.96);
    ctx.closePath();
    ctx.fill();

    if (!isFront) {
      traceForeSleeve();
      ctx.fillStyle = _ARM_BACK_DIM;
      ctx.fill();
    }

    // Rim light po gornej/przedniej krawedzi przedramienia
    ctx.strokeStyle = armRimCol;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(1.2, litSign * elbowR * 0.78);
    ctx.lineTo(foreLen * 0.76, litSign * wristR * 0.85);
    ctx.stroke();

    traceForeSleeve();
    ctx.strokeStyle = _ARM_OUTLINE;
    ctx.lineWidth = outerArmLW - 0.1;
    ctx.stroke();

    // 3. Wzmocniona lata ochronna na lokciu (Tactical Elbow Pad)
    ctx.fillStyle = '#181e26';
    ctx.beginPath();
    ctx.ellipse(foreLen * 0.16, shadeSign * elbowR * 0.25, elbowR * 0.74, elbowR * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = _ARM_SEAM;
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Szew mankietu nad rekawica
    ctx.strokeStyle = _ARM_SEAM;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(foreLen * 0.75, -wristR * 0.98);
    ctx.lineTo(foreLen * 0.75, wristR * 0.98);
    ctx.stroke();
  } else {
    const skinFore = isFront ? (v.skinMid || '#f5b078') : (v.skinBack || '#de935e');
    ctx.beginPath();
    ctx.arc(0, 0, elbowR * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = skinFore;
    ctx.fill();

    // Zwezane anatomiczne przedramie (pelniejszy miesien przy lokciu -> smukly nadgarstek)
    const traceBareForearm = () => {
      ctx.beginPath();
      if (isSculpted) {
        ctx.moveTo(0, -elbowR * 0.88);
        ctx.quadraticCurveTo(foreLen * 0.26, -elbowR * 1.32, foreLen * 0.64, -wristR * 1.12);
        ctx.lineTo(foreLen * 0.84, -wristR * 0.96);
        ctx.lineTo(foreLen * 0.84, wristR * 0.96);
        ctx.quadraticCurveTo(foreLen * 0.34, elbowR * 1.18, 0, elbowR * 0.88);
      } else {
        ctx.moveTo(0, -elbowR * 0.94);
        ctx.quadraticCurveTo(foreLen * 0.25, -elbowR * 1.04, foreLen * 0.80, -wristR * 0.94);
        ctx.lineTo(foreLen * 0.80, wristR * 0.94);
        ctx.quadraticCurveTo(foreLen * 0.28, elbowR * 1.00, 0, elbowR * 0.94);
      }
      ctx.closePath();
    };

    traceBareForearm();
    ctx.fillStyle = skinFore;
    ctx.fill();

    // Cel-shading po dolnej/tylnej stronie przedramienia
    ctx.fillStyle = _ARM_CEL_SHADE;
    ctx.beginPath();
    ctx.moveTo(0, shadeSign * 0.15);
    ctx.lineTo(foreLen * 0.80, shadeSign * 0.12);
    ctx.lineTo(foreLen * 0.80, shadeSign * wristR * 0.94);
    ctx.quadraticCurveTo(foreLen * 0.28, shadeSign * elbowR * 1.00, 0, shadeSign * elbowR * 0.94);
    ctx.closePath();
    ctx.fill();

    if (!isFront) {
      traceBareForearm();
      ctx.fillStyle = _ARM_BACK_DIM;
      ctx.fill();
    }

    // Rim light na przedniej/gornej krawedzi przedramienia
    ctx.strokeStyle = armRimCol;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(1.2, litSign * elbowR * 0.78);
    ctx.lineTo(foreLen * 0.74, litSign * wristR * 0.82);
    ctx.stroke();

    traceBareForearm();
    ctx.strokeStyle = _ARM_OUTLINE;
    ctx.lineWidth = outerArmLW - 0.1;
    ctx.stroke();

    if (isZombie) {
      ctx.strokeStyle = isFront ? '#d8ead2' : '#a7c0a1';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(0, -elbowR * 0.72);
      ctx.lineTo(foreLen * 0.76, -wristR * 0.90);
      ctx.stroke();
    }
  }

  if (isFront && v.hasWristband) {
    const bandX = foreLen * 0.52;
    const bandW = 4.0;
    ctx.fillStyle = v.wristbandColor;
    ctx.fillRect(bandX, -wristR - 0.5, bandW, (wristR + 0.5) * 2);
    ctx.strokeStyle = _ARM_SEAM;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(bandX, -wristR - 0.5, bandW, (wristR + 0.5) * 2);
  }
  }

  if (isJuggernaut) {
    drawJuggernautForearmArmor(ctx, foreLen, elbowR, wristR, isFront);
  }

  // DLON BOJOWA W REKAWICY TAKTYCZNEJ (z poprawna orientacja dla facing=+1 i -1)
  drawTacticalHand(ctx, foreLen, wristR, isFront, muscle, isSculpted, v, playerRef, facing);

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
