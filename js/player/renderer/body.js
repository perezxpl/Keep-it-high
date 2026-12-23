// =========================================================================
// PLAYER/RENDERER/BODY.JS - WARSTWY TLA, TORS, PAS, PANCERZ I PIERWSZY PLAN
// =========================================================================

import { getPantsCamoType, getPantsPalette } from '../pants.js';
import { getCamoPattern, drawCamoSplotches, drawTorsoShirt } from '../torso.js';
import { drawBackWeapon } from '../holsters.js';
import { drawHeldWeapon } from '../../weapons.js';
import { hasJetpackEquipped } from '../../classes/index.js';
import {
  drawLimbStump,
  drawPlateCarrierOverlay,
  drawTorsoWounds,
  renderArm,
  renderIKLeg,
  drawJetpack
} from '../limbs.js';
import { drawJuggernautTorsoArmor } from '../juggernaut.js';
import { drawHeadAndNeck } from './head.js';
import {
  hasLegendaryWingsEquipped,
  drawLegendaryFarWing,
  drawLegendaryWings,
  drawPhoenixBodyAura
} from './legendaryCosmetics.js';
import { drawCostumeTorso } from './costumes.js';

/**
 * Rysuje kaluze krwi (u powalonego zombie) oraz konczyny w tle
 */
export function drawBackgroundLimbs(
  ctx, p, v, hipX, hipY, hipRightX, hipLeftX, plantFloorY,
  joints, pose, currentFacingDir, isRightLimbForeground, armColBack,
  armFrontDis, armBackDis, legFrontDis, legBackDis
) {
  const legThighBack = v.legThighBack || '#991b1b';
  const legShinBack = v.legShinBack || '#b91c1c';
  const bootBack = v.bootBack || '#111827';

  // Kaluza ciemnej krwi pod powalonym cialem lub reanimujacym sie trupem na podlozu
  if (p.isZombie && (p.isDead || p.riseTimer > 0)) {
    ctx.save();
    ctx.fillStyle = 'rgba(70, 10, 10, 0.72)';
    ctx.beginPath();
    ctx.ellipse(hipX, plantFloorY, 26, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(40, 5, 5, 0.88)';
    ctx.beginPath();
    ctx.ellipse(hipX + 3 * currentFacingDir, plantFloorY, 18, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (p._isFrontShowcase) {
    // Symetryczny widok en face: obie nogi pod miednica i pasem, rowno oswietlone
    const legThighFront = v.legThighFront || '#dc2626';
    const legShinFront = v.legShinFront || '#e53935';
    const bootFront = v.bootColor || '#18181b';
    if (!legFrontDis) {
      renderIKLeg(ctx, hipRightX, hipY, pose.footFrontX, pose.footFrontY, p.thighLen, p.shinLen, pose.footFrontAnkle, -1, legThighFront, legShinFront, bootFront, true, v, p, 'right');
    }
    if (!legBackDis) {
      renderIKLeg(ctx, hipLeftX, hipY, pose.footBackX, pose.footBackY, p.thighLen, p.shinLen, pose.footBackAnkle, 1, legThighFront, legShinFront, bootFront, true, v, p, 'left');
    }
    return;
  }

  if (isRightLimbForeground) {
    if (!armBackDis) {
      if (!p.isReloading && Number.isFinite(joints.shLeftX) && Number.isFinite(joints.shLeftY)) {
        renderArm(ctx, joints.shLeftX, joints.shLeftY, pose.armBackSwing, pose.armBackElbow, currentFacingDir, armColBack, null, false, v, joints.effUpperArmLen, joints.effForearmLen, p);
      }
    } else {
      drawLimbStump(ctx, joints.shLeftX, joints.shLeftY, pose.armBackSwing, 'arm', currentFacingDir, v, false);
    }

    if (!legBackDis) {
      renderIKLeg(ctx, hipLeftX, hipY, pose.footBackX, pose.footBackY, p.thighLen, p.shinLen, pose.footBackAnkle, currentFacingDir, legThighBack, legShinBack, bootBack, false, v, p, 'left');
    } else {
      drawLimbStump(ctx, hipLeftX, hipY, pose.torsoTilt, 'leg', currentFacingDir, v, false);
    }
  } else {
    if (!armFrontDis) {
      if (!p.isReloading && Number.isFinite(joints.shRightX) && Number.isFinite(joints.shRightY)) {
        renderArm(ctx, joints.shRightX, joints.shRightY, pose.armFrontSwing, pose.armFrontElbow, currentFacingDir, armColBack, null, false, v, joints.effUpperArmLen, joints.effForearmLen, p);
      }
    } else {
      drawLimbStump(ctx, joints.shRightX, joints.shRightY, pose.armFrontSwing, 'arm', currentFacingDir, v, false);
    }

    if (!legFrontDis) {
      renderIKLeg(ctx, hipRightX, hipY, pose.footFrontX, pose.footFrontY, p.thighLen, p.shinLen, pose.footFrontAnkle, currentFacingDir, legThighBack, legShinBack, bootBack, false, v, p, 'right');
    } else {
      drawLimbStump(ctx, hipRightX, hipY, pose.torsoTilt, 'leg', currentFacingDir, v, false);
    }
  }
}

/**
 * Rysuje caly zespól tulowia: szyja, miednica/bojowki, koszulka, pas taktyczny,
 * plate carrier, pancerz Juggernauta, rany torsu, jetpack, bron na plecach oraz glowe.
 */
export function drawTorsoAndGear(
  ctx, p, v, hipX, hipY, pose, absCos, absSin, cosYaw,
  currentFacingDir, isLookingAway, isNearProfile, muscle, isSculpted, dmgRatio
) {
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(pose.torsoTilt);

  const fDir = currentFacingDir;
  const isFemale = !!(v && (v.isFemale || v.gender === 'female') && !p.isZombie);

  const waistHalfW = (4.65 + absSin * 1.2) * muscle * (isFemale ? 0.72 : 1.0);
  const shoulderHalfW = (4.8 + absSin * 1.5) * (isSculpted ? muscle * (isFemale ? 0.96 : 1.22) : (isFemale ? muscle * 0.94 : muscle));
  const waistY = -3.8;

  // Dalsze (tylne) legendarne skrzydlo ZA szyja i tulowiem (prawdziwa glebia 2.5D)
  const preWingSkin = (!p.isZombie && (hasJetpackEquipped(p) || !!v.forceJetpackBackpack || hasLegendaryWingsEquipped(p, v)))
    ? (v.jetpackSkin || p.customVisuals?.jetpackSkin || null)
    : null;
  const hasPreLegendaryWings = (preWingSkin === 'angel_wings' || preWingSkin === 'obsidian_cyber_wings');
  if (hasPreLegendaryWings) {
    drawLegendaryFarWing(ctx, p, v, currentFacingDir, isLookingAway, absCos, waistHalfW, shoulderHalfW, preWingSkin);
  }
  if (!p.isZombie && v && v.trailEffect === 'phoenix_trail') {
    drawPhoenixBodyAura(ctx, p, v, currentFacingDir, shoulderHalfW);
  }

  const activeCostumeId = (!p.isZombie && v && v.costumeSkin) ? v.costumeSkin : null;
  const neckMult = isFemale ? (muscle * 0.76) : muscle;
  const neckBackX = -fDir * (3.1 * absCos + 2.6 * (1 - absCos)) * neckMult;
  const neckFrontX = fDir * (1.9 * absCos + 2.6 * (1 - absCos)) * neckMult;
  const beltTopY = -4.6;
  const beltBotY = -1.4;

  if (activeCostumeId) {
    drawCostumeTorso(ctx, p, v, activeCostumeId, shoulderHalfW, waistHalfW, waistY, fDir, neckBackX, neckFrontX, isLookingAway);
    p.currentClass?.onDrawBelt?.(ctx, p, v, fDir, waistHalfW, beltTopY, beltBotY);
  } else {
  // SZYJA
  if (p.isZombie) {
    ctx.fillStyle = v.skinMid || '#4a5d4e';
  } else {
    const neckGrad = ctx.createLinearGradient(
      Math.min(neckBackX, neckFrontX), 0,
      Math.max(neckBackX, neckFrontX), 0
    );
    if (fDir > 0) {
      neckGrad.addColorStop(0.0, v.skinDark);
      neckGrad.addColorStop(0.45, v.skinBack);
      neckGrad.addColorStop(0.85, v.skinMid);
      neckGrad.addColorStop(1.0, v.skinLight);
    } else {
      neckGrad.addColorStop(0.0, v.skinLight);
      neckGrad.addColorStop(0.15, v.skinMid);
      neckGrad.addColorStop(0.55, v.skinBack);
      neckGrad.addColorStop(1.0, v.skinDark);
    }
    ctx.fillStyle = neckGrad;
  }

  const neckTopBackY = (p.isDead && (!p.hasHead || p.decapitated || p.severedHead)) ? -28.8 : -30.0;
  const neckTopFrontY = (p.isDead && (!p.hasHead || p.decapitated || p.severedHead)) ? -27.8 : -29.0;
  ctx.beginPath();
  ctx.moveTo(neckBackX * 0.96, neckTopBackY);
  ctx.quadraticCurveTo(neckBackX * 0.90, -26.0, neckBackX * 1.08, -23.6);
  ctx.lineTo(neckFrontX * 1.15, -22.6);
  ctx.quadraticCurveTo(neckFrontX * 0.92, -25.2, neckFrontX * 0.95, neckTopFrontY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 0.95;
  ctx.stroke();

  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.beginPath();
  ctx.moveTo(neckBackX * 0.20, -27.2);
  ctx.lineTo(neckFrontX * 0.95, -26.5);
  ctx.lineTo(neckFrontX * 0.85, -24.8);
  ctx.lineTo(neckBackX * 0.10, -25.8);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(-fDir * 0.8, -27.0);
  ctx.quadraticCurveTo(fDir * 0.4, -25.2, neckFrontX * 0.75, -23.2);
  ctx.stroke();

  // MIEDNICA, POSLADKI I KROK
  const thighMatchHalfW = 4.15 * muscle * (isFemale ? 1.06 : 1.0);
  const pelvisTopY = isFemale ? -2.4 : -2.2;
  const pelvisBottomY = 4.4;
  const gluteOutX = -fDir * (waistHalfW + (isFemale ? 2.45 : 0.55) * absCos);
  const pelvisBackBottomX = -fDir * (thighMatchHalfW - (isFemale ? 0.15 : 0.35) * absCos);
  const pelvisFrontBottomX = fDir * (thighMatchHalfW + (isFemale ? 0.45 : 0.35) * absCos);

  const pantsStyle = v.pantsStyle || 'cargo_long';
  const pantsColor = v.pantsColor || v.legThighFront || '#18181b';
  const pantsCamo = getPantsCamoType(pantsStyle);
  const pantsPal = getPantsPalette(pantsColor);

  const tracePelvis = () => {
    ctx.beginPath();
    ctx.moveTo(-fDir * waistHalfW, pelvisTopY);
    if (isFemale) {
      ctx.bezierCurveTo(
        gluteOutX * 1.04, -0.6,
        gluteOutX * 1.02, 2.5,
        pelvisBackBottomX, pelvisBottomY
      );
      ctx.lineTo(pelvisFrontBottomX, pelvisBottomY - 0.3);
      ctx.bezierCurveTo(
        fDir * (waistHalfW + 1.05 * absCos), 2.1,
        fDir * (waistHalfW + 0.78 * absCos), -0.3,
        fDir * waistHalfW, pelvisTopY
      );
    } else {
      ctx.bezierCurveTo(
        gluteOutX, -0.4,
        gluteOutX * 0.96, 2.2,
        pelvisBackBottomX, pelvisBottomY
      );
      ctx.lineTo(pelvisFrontBottomX, pelvisBottomY - 0.4);
      ctx.quadraticCurveTo(
        fDir * (waistHalfW + 0.20 * absCos), 0.8,
        fDir * waistHalfW, pelvisTopY
      );
    }
    ctx.closePath();
  };

  tracePelvis();

  if (pantsCamo) {
    const pat = getCamoPattern(pantsCamo, ctx);
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fill();
    } else {
      ctx.save();
      ctx.clip();
      drawCamoSplotches(ctx, pantsCamo, -waistHalfW * 1.25, pelvisTopY - 1, waistHalfW * 1.25, pelvisBottomY + 1);
      ctx.restore();
      tracePelvis();
    }
  } else {
    if (p.isZombie) {
      ctx.fillStyle = pantsPal.base || '#27272a';
    } else {
      const pelvisGrad = ctx.createLinearGradient(0, pelvisTopY, -fDir * waistHalfW, pelvisBottomY);
      pelvisGrad.addColorStop(0.0, pantsPal.light);
      pelvisGrad.addColorStop(0.45, pantsPal.base);
      pelvisGrad.addColorStop(1.0, pantsPal.dark);
      ctx.fillStyle = pelvisGrad;
    }
    ctx.fill();
  }

  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-fDir * waistHalfW, pelvisTopY);
  if (isFemale) {
    ctx.bezierCurveTo(
      gluteOutX * 1.04, -0.6,
      gluteOutX * 1.02, 2.5,
      pelvisBackBottomX, pelvisBottomY
    );
    ctx.moveTo(fDir * waistHalfW, pelvisTopY);
    ctx.bezierCurveTo(
      fDir * (waistHalfW + 1.05 * absCos), 2.1,
      fDir * (waistHalfW + 0.78 * absCos), -0.3,
      pelvisFrontBottomX, pelvisBottomY - 0.3
    );
  } else {
    ctx.bezierCurveTo(
      gluteOutX, -0.4,
      gluteOutX * 0.96, 2.2,
      pelvisBackBottomX, pelvisBottomY
    );
    ctx.moveTo(fDir * waistHalfW, pelvisTopY);
    ctx.quadraticCurveTo(
      fDir * (waistHalfW + 0.20 * absCos), 0.8,
      pelvisFrontBottomX, pelvisBottomY - 0.4
    );
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-fDir * 0.6, pelvisTopY + 0.6);
  ctx.lineTo(fDir * 1.4, 2.8);
  ctx.moveTo(-fDir * waistHalfW * 0.45, 1.4);
  ctx.quadraticCurveTo(0, 3.2, fDir * waistHalfW * 0.55, 2.4);
  ctx.stroke();

  // BAZA MUNDURU: TAKTYCZNY COMBAT SHIRT / T-SHIRT
  drawTorsoShirt(
    ctx, p, v, absCos, absSin, cosYaw, isLookingAway,
    shoulderHalfW, waistHalfW, waistY, fDir, neckBackX, neckFrontX
  );

  // PAS TAKTYCZNY PMC
  if (p.isZombie) {
    ctx.fillStyle = '#18181b';
  } else {
    const beltGrad = ctx.createLinearGradient(-waistHalfW, 0, waistHalfW, 0);
    beltGrad.addColorStop(0.0, '#09090b');
    beltGrad.addColorStop(0.5, '#18181b');
    beltGrad.addColorStop(1.0, '#09090b');
    ctx.fillStyle = beltGrad;
  }

  ctx.beginPath();
  ctx.moveTo(-waistHalfW - 0.2, beltTopY);
  ctx.quadraticCurveTo(0, beltTopY + 0.6, waistHalfW + 0.2, beltTopY);
  ctx.lineTo(waistHalfW + 0.1, beltBotY);
  ctx.quadraticCurveTo(0, beltBotY + 0.7, -waistHalfW - 0.1, beltBotY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  const buckleX = fDir * (waistHalfW * 0.48);
  ctx.fillStyle = '#52525b';
  ctx.fillRect(buckleX - 1.5, beltTopY + 0.6, 3.0, 2.3);
  ctx.fillStyle = '#71717a';
  ctx.fillRect(buckleX - 0.9, beltTopY + 1.0, 1.8, 1.5);

  p.currentClass?.onDrawBelt?.(ctx, p, v, fDir, waistHalfW, beltTopY, beltBotY);
  }

  const hasEquippedVest = !!(p.hasVest || v.hasVest);
  if (hasEquippedVest) {
    drawPlateCarrierOverlay(ctx, p, v, absCos, absSin, cosYaw, isLookingAway, shoulderHalfW, waistHalfW, waistY);
  }
  if (p.isJuggernaut && !p.isZombie) {
    drawJuggernautTorsoArmor(ctx, p, absCos, absSin, cosYaw, isLookingAway, shoulderHalfW, waistHalfW, waistY, fDir);
  }

  const plateW = Math.min(shoulderHalfW, waistHalfW) * 1.5;

  if (!p.isZombie) {
    drawTorsoWounds(ctx, dmgRatio, absCos, absSin, cosYaw, plateW, waistHalfW, shoulderHalfW, isLookingAway);
  }

  const wingSkin = preWingSkin;
  const hasJetpackOnBack = !p.isZombie && (hasJetpackEquipped(p) || !!v.forceJetpackBackpack || !!wingSkin);
  const isLegendaryWings = hasPreLegendaryWings;
  if (isLegendaryWings) {
    if (!p._isFrontShowcase) {
      drawLegendaryWings(ctx, p, v, currentFacingDir, isLookingAway, absCos, waistHalfW, shoulderHalfW, wingSkin, true);
    }
  } else if (hasJetpackOnBack && !p._isFrontShowcase) {
    drawJetpack(ctx, p, currentFacingDir, isLookingAway, absCos, absSin, waistHalfW, shoulderHalfW, v);
  }
  if (!p._isFrontShowcase) {
    drawBackWeapon(ctx, p, currentFacingDir, waistHalfW, shoulderHalfW, v, hasJetpackOnBack && !isLegendaryWings);
  }

  // GLOWA, TWARZ, HELM, MASKA I OZDOBA SZYI
  drawHeadAndNeck(ctx, p, v, hipX, hipY, pose, currentFacingDir, isLookingAway, isNearProfile, dmgRatio);

  ctx.restore();
}

/**
 * Rysuje konczyny oraz trzymana bron na pierwszym planie w kolejnosci warstw zaleznej od zwrotu postaci
 */
export function drawForegroundLimbsAndWeapon(
  ctx, p, v, hipY, hipRightX, hipLeftX, joints, pose,
  currentFacingDir, isRightLimbForeground, isArmedThrowableIdle, weaponHold, armColBack,
  armFrontDis, armBackDis, legFrontDis, legBackDis
) {
  const armColFront = v.armColorFront || '#e53935';
  const legThighFront = v.legThighFront || '#dc2626';
  const legShinFront = v.legShinFront || '#e53935';
  const bootFront = v.bootColor || '#18181b';

  if (p._isFrontShowcase) {
    // Symetryczna poza stojąca na wprost ekranu: ramiona na pierwszym planie po bokach torsu
    if (!armFrontDis && Number.isFinite(joints.shRightX) && Number.isFinite(joints.shRightY)) {
      renderArm(ctx, joints.shRightX, joints.shRightY, pose.armFrontSwing, pose.armFrontElbow, -1, armColFront, null, true, v, joints.effUpperArmLen, joints.effForearmLen, p);
    }
    if (!armBackDis && Number.isFinite(joints.shLeftX) && Number.isFinite(joints.shLeftY)) {
      renderArm(ctx, joints.shLeftX, joints.shLeftY, pose.armBackSwing, pose.armBackElbow, 1, armColFront, null, true, v, joints.effUpperArmLen, joints.effForearmLen, p);
    }
    p.currentClass?.onDrawOverlay?.(ctx, p);
    return;
  }

  if (isRightLimbForeground) {
    // 1. PATRZENIE W PRAWO:
    if (!legFrontDis) {
      renderIKLeg(ctx, hipRightX, hipY, pose.footFrontX, pose.footFrontY, p.thighLen, p.shinLen, pose.footFrontAnkle, currentFacingDir, legThighFront, legShinFront, bootFront, true, v, p, 'right');
    } else {
      drawLimbStump(ctx, hipRightX, hipY, pose.torsoTilt, 'leg', currentFacingDir, v, true);
    }

    if (p.isReloading && !armBackDis && Number.isFinite(joints.shLeftX) && Number.isFinite(joints.shLeftY)) {
      renderArm(ctx, joints.shLeftX, joints.shLeftY, pose.armBackSwing, pose.armBackElbow, currentFacingDir, armColBack, null, false, v, joints.effUpperArmLen, joints.effForearmLen, p);
    }

    if (!isArmedThrowableIdle) {
      drawHeldWeapon(ctx, p, weaponHold);
    }

    if (!armFrontDis) {
      if (Number.isFinite(joints.shRightX) && Number.isFinite(joints.shRightY)) {
        renderArm(ctx, joints.shRightX, joints.shRightY, pose.armFrontSwing, pose.armFrontElbow, currentFacingDir, armColFront, null, true, v, joints.effUpperArmLen, joints.effForearmLen, p);
      }
    } else {
      drawLimbStump(ctx, joints.shRightX, joints.shRightY, pose.armFrontSwing, 'arm', currentFacingDir, v, true);
    }
  } else {
    // 2. PATRZENIE W LEWO:
    if (p.isReloading && !armFrontDis && Number.isFinite(joints.shRightX) && Number.isFinite(joints.shRightY)) {
      renderArm(ctx, joints.shRightX, joints.shRightY, pose.armFrontSwing, pose.armFrontElbow, currentFacingDir, armColBack, null, false, v, joints.effUpperArmLen, joints.effForearmLen, p);
    }

    if (!isArmedThrowableIdle) {
      drawHeldWeapon(ctx, p, weaponHold);
    }

    if (!legBackDis) {
      renderIKLeg(ctx, hipLeftX, hipY, pose.footBackX, pose.footBackY, p.thighLen, p.shinLen, pose.footBackAnkle, currentFacingDir, legThighFront, legShinFront, bootFront, true, v, p, 'left');
    } else {
      drawLimbStump(ctx, hipLeftX, hipY, pose.torsoTilt, 'leg', currentFacingDir, v, true);
    }

    if (!armBackDis) {
      if (Number.isFinite(joints.shLeftX) && Number.isFinite(joints.shLeftY)) {
        renderArm(ctx, joints.shLeftX, joints.shLeftY, pose.armBackSwing, pose.armBackElbow, currentFacingDir, armColFront, null, true, v, joints.effUpperArmLen, joints.effForearmLen, p);
      }
    } else {
      drawLimbStump(ctx, joints.shLeftX, joints.shLeftY, pose.armBackSwing, 'arm', currentFacingDir, v, true);
    }
  }

  p.currentClass?.onDrawOverlay?.(ctx, p);
}
