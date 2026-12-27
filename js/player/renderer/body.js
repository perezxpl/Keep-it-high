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

const _OUTLINE_DARK = '#0c1117';
const _SEAM_INNER = 'rgba(10, 14, 20, 0.52)';
const _CEL_SHADE = 'rgba(5, 8, 14, 0.22)';
const _RIM_LIGHT = 'rgba(255, 255, 255, 0.15)';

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
 * Rysuje caly zespol tulowia: szyja, miednica/bojowki, koszulka, pas taktyczny,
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

  // Atletyczny kroj V: wyrazniejsze zwezenie w talii i pelniejsze, twardsze barki
  const waistHalfW = (4.48 + absSin * 1.15) * muscle * (isFemale ? 0.72 : 1.0);
  const shoulderHalfW = (5.12 + absSin * 1.55) * (isSculpted ? muscle * (isFemale ? 0.96 : 1.22) : (isFemale ? muscle * 0.94 : muscle));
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

  const chestLiftY = -(pose && Number.isFinite(pose.idleChestLift) ? pose.idleChestLift : 0);
  const activeCostumeId = (!p.isZombie && v && v.costumeSkin) ? v.costumeSkin : null;
  const neckMult = isFemale ? (muscle * 0.76) : muscle;
  const neckBackX = -fDir * (3.1 * absCos + 2.6 * (1 - absCos)) * neckMult;
  const neckFrontX = fDir * (1.9 * absCos + 2.6 * (1 - absCos)) * neckMult;
  const beltTopY = -4.7;
  const beltBotY = -1.3;

  if (activeCostumeId) {
    if (chestLiftY !== 0) ctx.translate(0, chestLiftY * 0.55);
    drawCostumeTorso(ctx, p, v, activeCostumeId, shoulderHalfW, waistHalfW, waistY, fDir, neckBackX, neckFrontX, isLookingAway);
    p.currentClass?.onDrawBelt?.(ctx, p, v, fDir, waistHalfW, beltTopY, beltBotY);
    if (chestLiftY !== 0) ctx.translate(0, chestLiftY * 0.45);
  } else {
  // SZYJA (plaski kolor bazowy + cel-shading + rim light, ZERO gradientow)
  if (chestLiftY !== 0) ctx.translate(0, chestLiftY);
  ctx.fillStyle = p.isZombie ? (v.skinMid || '#4a5d4e') : (v.skinMid || '#f5b078');

  const neckTopBackY = (p.isDead && (!p.hasHead || p.decapitated || p.severedHead)) ? -28.8 : -30.0;
  const neckTopFrontY = (p.isDead && (!p.hasHead || p.decapitated || p.severedHead)) ? -27.8 : -29.0;
  ctx.beginPath();
  ctx.moveTo(neckBackX * 0.96, neckTopBackY);
  ctx.quadraticCurveTo(neckBackX * 0.90, -26.0, neckBackX * 1.08, -23.6);
  ctx.lineTo(neckFrontX * 1.15, -22.6);
  ctx.quadraticCurveTo(neckFrontX * 0.92, -25.2, neckFrontX * 0.95, neckTopFrontY);
  ctx.closePath();
  ctx.fill();

  // Cel-shading: tylny pas cienia szyi + cien pod zuchwa
  ctx.fillStyle = _CEL_SHADE;
  ctx.beginPath();
  ctx.moveTo(neckBackX * 0.96, neckTopBackY);
  ctx.quadraticCurveTo(neckBackX * 0.90, -26.0, neckBackX * 1.08, -23.6);
  ctx.lineTo(neckBackX * 0.05, -23.2);
  ctx.lineTo(neckBackX * 0.15, neckTopBackY + 0.5);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(neckBackX * 0.20, -27.4);
  ctx.lineTo(neckFrontX * 0.95, -26.6);
  ctx.lineTo(neckFrontX * 0.85, -24.7);
  ctx.lineTo(neckBackX * 0.10, -25.8);
  ctx.closePath();
  ctx.fill();

  // Rim light na przedniej krawedzi szyi
  ctx.strokeStyle = _RIM_LIGHT;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(neckFrontX * 0.85, neckTopFrontY + 1.0);
  ctx.quadraticCurveTo(neckFrontX * 0.82, -25.2, neckFrontX * 0.98, -23.2);
  ctx.stroke();

  // Kontur zewnetrzny szyi
  ctx.strokeStyle = _OUTLINE_DARK;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(neckBackX * 0.96, neckTopBackY);
  ctx.quadraticCurveTo(neckBackX * 0.90, -26.0, neckBackX * 1.08, -23.6);
  ctx.moveTo(neckFrontX * 1.15, -22.6);
  ctx.quadraticCurveTo(neckFrontX * 0.92, -25.2, neckFrontX * 0.95, neckTopFrontY);
  ctx.stroke();

  // Subtelna linia miesnia MOS (wewnetrzny detal)
  ctx.strokeStyle = 'rgba(10, 14, 20, 0.36)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(-fDir * 0.8, -27.0);
  ctx.quadraticCurveTo(fDir * 0.4, -25.2, neckFrontX * 0.75, -23.2);
  ctx.stroke();
  if (chestLiftY !== 0) ctx.translate(0, -chestLiftY);

  // MIEDNICA, POSLADKI I KROK
  const thighMatchHalfW = 4.18 * muscle * (isFemale ? 1.06 : 1.0);
  const pelvisTopY = isFemale ? -2.4 : -2.2;
  const pelvisBottomY = 4.4;
  const gluteOutX = -fDir * (waistHalfW + (isFemale ? 2.45 : 0.65) * absCos);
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
        fDir * (waistHalfW + 0.25 * absCos), 0.8,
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
    ctx.fillStyle = pantsPal.base || '#27272a';
    ctx.fill();
  }

  // Cel-shading: tylny cien na biodrach i krok
  ctx.fillStyle = _CEL_SHADE;
  ctx.beginPath();
  ctx.moveTo(-fDir * waistHalfW, pelvisTopY);
  ctx.bezierCurveTo(gluteOutX, -0.4, gluteOutX * 0.96, 2.2, pelvisBackBottomX, pelvisBottomY);
  ctx.lineTo(-fDir * (waistHalfW * 0.12), pelvisBottomY - 0.2);
  ctx.lineTo(-fDir * (waistHalfW * 0.18), pelvisTopY);
  ctx.closePath();
  ctx.fill();

  // Subtelny rim light na przedniej krawedzi bioder
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(fDir * (waistHalfW - 0.5), pelvisTopY + 0.6);
  ctx.quadraticCurveTo(fDir * (waistHalfW + 0.05 * absCos), 0.8, pelvisFrontBottomX - fDir * 0.6, pelvisBottomY - 0.8);
  ctx.stroke();

  // Zewnetrzny kontur miednicy
  ctx.strokeStyle = _OUTLINE_DARK;
  ctx.lineWidth = 1.65;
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
      fDir * (waistHalfW + 0.25 * absCos), 0.8,
      pelvisFrontBottomX, pelvisBottomY - 0.4
    );
  }
  ctx.stroke();

  // Wewnetrzne szwy rozporka i kieszeni biodrowej
  ctx.strokeStyle = _SEAM_INNER;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-fDir * 0.5, pelvisTopY + 0.7);
  ctx.lineTo(fDir * 1.35, 2.8);
  ctx.moveTo(-fDir * waistHalfW * 0.45, 1.3);
  ctx.quadraticCurveTo(0, 3.0, fDir * waistHalfW * 0.55, 2.3);
  ctx.stroke();

  // BAZA MUNDURU: TAKTYCZNY COMBAT SHIRT / T-SHIRT (unosi sie delikatnie z oddechem)
  if (chestLiftY !== 0) ctx.translate(0, chestLiftY);
  drawTorsoShirt(
    ctx, p, v, absCos, absSin, cosYaw, isLookingAway,
    shoulderHalfW, waistHalfW, waistY, fDir, neckBackX, neckFrontX
  );
  if (chestLiftY !== 0) ctx.translate(0, -chestLiftY);

  // PAS TAKTYCZNY PMC (ostro rozcina tors od spodni, zakotwiczony na miednicy)
  // Cien rzucany pod pasem na spodnie
  ctx.fillStyle = 'rgba(5, 8, 14, 0.26)';
  ctx.fillRect(-waistHalfW - 0.2, beltBotY - 0.1, (waistHalfW + 0.2) * 2, 1.25);

  ctx.fillStyle = p.isZombie ? '#18181b' : '#181e26';
  ctx.beginPath();
  ctx.moveTo(-waistHalfW - 0.35, beltTopY);
  ctx.quadraticCurveTo(0, beltTopY + 0.55, waistHalfW + 0.35, beltTopY);
  ctx.lineTo(waistHalfW + 0.25, beltBotY);
  ctx.quadraticCurveTo(0, beltBotY + 0.65, -waistHalfW - 0.25, beltBotY);
  ctx.closePath();
  ctx.fill();

  // Tylny cien pasa + gorna krawedz swiatla (bevel)
  ctx.fillStyle = 'rgba(5, 8, 14, 0.28)';
  ctx.fillRect(-waistHalfW - 0.3, beltTopY + 0.2, waistHalfW * 0.85, beltBotY - beltTopY);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-waistHalfW * 0.55, beltTopY + 0.55);
  ctx.quadraticCurveTo(0, beltTopY + 0.95, waistHalfW, beltTopY + 0.5);
  ctx.stroke();

  // Zewnetrzny kontur pasa
  ctx.strokeStyle = _OUTLINE_DARK;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(-waistHalfW - 0.35, beltTopY);
  ctx.quadraticCurveTo(0, beltTopY + 0.55, waistHalfW + 0.35, beltTopY);
  ctx.lineTo(waistHalfW + 0.25, beltBotY);
  ctx.quadraticCurveTo(0, beltBotY + 0.65, -waistHalfW - 0.25, beltBotY);
  ctx.closePath();
  ctx.stroke();

  // Metaliczna klamra taktyczna typu Cobra z przodu pasa
  const buckleX = fDir * (waistHalfW * 0.44);
  ctx.fillStyle = '#334155';
  ctx.fillRect(buckleX - 1.7, beltTopY + 0.45, 3.4, 2.55);
  ctx.strokeStyle = _OUTLINE_DARK;
  ctx.lineWidth = 0.85;
  ctx.strokeRect(buckleX - 1.7, beltTopY + 0.45, 3.4, 2.55);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(buckleX - 0.95, beltTopY + 0.9, 1.9, 1.65);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.fillRect(buckleX - 0.75, beltTopY + 1.0, 1.4, 0.5);

  // 1-2 kompaktowe ladownice taktyczne na pasie (dla klas bez wlasnego onDrawBelt)
  if (!p.isZombie && !(p.currentClass && p.currentClass.onDrawBelt)) {
    const rearPouchX = -fDir * (waistHalfW * 0.62) - 1.3;
    const midPouchX = -fDir * (waistHalfW * 0.14) - 1.05;
    const pouchY = beltTopY - 0.15;

    // Tylna ladownica narzedziowa / granatowa
    ctx.fillStyle = '#262f3b';
    ctx.fillRect(rearPouchX, pouchY, 2.6, 3.4);
    ctx.fillStyle = '#181e26';
    ctx.fillRect(rearPouchX + 0.15, pouchY + 0.15, 2.3, 1.25);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(rearPouchX + 0.3, pouchY + 0.25, 1.9, 0.35);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(rearPouchX + 1.0, pouchY + 1.2, 0.6, 0.6);
    ctx.strokeStyle = _OUTLINE_DARK;
    ctx.lineWidth = 0.95;
    ctx.strokeRect(rearPouchX, pouchY, 2.6, 3.4);

    // Boczna kompaktowa ladownica magazynkowa
    ctx.fillStyle = '#262f3b';
    ctx.fillRect(midPouchX, pouchY + 0.2, 2.1, 3.15);
    ctx.fillStyle = '#181e26';
    ctx.fillRect(midPouchX + 0.15, pouchY + 0.3, 1.8, 1.1);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(midPouchX + 0.75, pouchY + 1.25, 0.6, 0.55);
    ctx.strokeStyle = _OUTLINE_DARK;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(midPouchX, pouchY + 0.2, 2.1, 3.15);
  }

  p.currentClass?.onDrawBelt?.(ctx, p, v, fDir, waistHalfW, beltTopY, beltBotY);
  if (chestLiftY !== 0) ctx.translate(0, chestLiftY);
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
    drawLegendaryWings(ctx, p, v, currentFacingDir, isLookingAway, absCos, waistHalfW, shoulderHalfW, wingSkin, true);
  } else if (hasJetpackOnBack) {
    drawJetpack(ctx, p, currentFacingDir, isLookingAway, absCos, absSin, waistHalfW, shoulderHalfW, v);
  }
  drawBackWeapon(ctx, p, currentFacingDir, waistHalfW, shoulderHalfW, v, hasJetpackOnBack && !isLegendaryWings);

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
