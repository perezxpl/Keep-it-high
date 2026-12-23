// =========================================================================
// PLAYER/RENDERER/HEAD.JS - GLOWA, TWARZ, OCZY, HELM, WLOSY, ZAROST I MASKA
// =========================================================================

import {
  getHairPalette,
  drawCharacterHairProfile,
  drawCharacterHairOverEarProfile,
  drawCharacterHairFrontOrBack
} from '../hair.js';
import { drawCharacterFacialHairProfile } from '../facialHair.js';
import { drawCharacterHeadgearProfile } from '../headgear.js';
import { drawCharacterMaskProfile } from '../mask.js';
import { drawCharacterNeckProfile } from '../neck.js';
import { getRollPoseTransform } from '../roll.js';
import { resolveLocalAimPitch } from './poseSolver.js';
import {
  drawHeadWoundsProfile,
  drawHeadWoundsFront,
  drawHeadWoundsAway
} from '../limbs.js';
import {
  drawJuggernautHelmetProfile,
  drawJuggernautHelmetFront,
  drawJuggernautHelmetBack
} from '../juggernaut.js';
import { drawArchangelHalo } from './legendaryCosmetics.js';
import { drawCostumeHead } from './costumes.js';

/**
 * Renderuje glowe (w widoku profilu, z tylu lub z przodu) wraz z helmem, wlosami,
 * zarostem, maska, oczami/szczeka zombie, ranami glowy oraz ozdoba szyi na dekolcie.
 */
export function drawHeadAndNeck(ctx, p, v, hipX, hipY, pose, currentFacingDir, isLookingAway, isNearProfile, dmgRatio) {
  ctx.save();
  if (p.isRolling && !p.isDead) {
    const rollPose = getRollPoseTransform(p);
    ctx.translate(1.2 * currentFacingDir * rollPose.legTuck, -28.0 + rollPose.headOffsetY);
  } else if (p.isProne && !p.isDead) {
    ctx.translate(-2.0 * currentFacingDir, -29.4 + ((p.headBob || 0) * 0.25));
  } else {
    ctx.translate(0.0, -30.5 + ((p.headBob || 0) * 0.35));
  }

  const activeCostumeId = (!p.isZombie && v && v.costumeSkin) ? v.costumeSkin : null;
  if (p.isDead && (!p.hasHead || p.decapitated || p.severedHead)) {
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(0, 3.5, 4.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.arc(0, 3.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-1.0, 2.5, 2.0, 2.0);
  } else if (activeCostumeId && !(p.isJuggernaut && (p.hasHelmet || v.hasHelmet))) {
    const isFemale = !!(v && (v.isFemale || v.gender === 'female') && !p.isZombie);
    const headKick = (!p.isDead && !p.isZombie) ? (p.recoilHeadKick || 0) : 0;
    if (isNearProfile) {
      ctx.scale(currentFacingDir, 1);
      if (!p.isRolling && !p.isDead) {
        ctx.translate(0, 2.4);
        ctx.rotate(pose.headPitch + headKick);
        ctx.translate(0, -2.4);
      } else {
        ctx.rotate(pose.headPitch + headKick);
      }
      drawCostumeHead(ctx, p, activeCostumeId, 'profile', isFemale);
    } else if (isLookingAway) {
      ctx.rotate((pose.headPitch + headKick) * 0.5);
      drawCostumeHead(ctx, p, activeCostumeId, 'back', isFemale);
    } else {
      ctx.rotate((pose.headPitch + headKick) * 0.5);
      drawCostumeHead(ctx, p, activeCostumeId, 'front', isFemale);
    }
  } else if (isNearProfile) {
    const isFemale = !!(v && (v.isFemale || v.gender === 'female') && !p.isZombie);
    const headKick = (!p.isDead && !p.isZombie) ? (p.recoilHeadKick || 0) : 0;
    ctx.scale(currentFacingDir, 1);
    if (!p.isRolling && !p.isDead) {
      // Pivot u podstawy czaszki (staw szczytowo-potyliczny) zapobiega odrywaniu glowy od szyi przy skrajnych katach
      ctx.translate(0, 2.4);
      ctx.rotate(pose.headPitch + headKick);
      ctx.translate(0, -2.4);
    } else {
      ctx.rotate(pose.headPitch + headKick);
    }

    // 1. ANATOMICZNA CZASZKA (LYSA GLOWA / MILITARY SHAVED HEAD)
    if (p.isZombie) {
      ctx.fillStyle = v.skinMid || '#4a5d4e';
    } else {
      const faceGrad = ctx.createLinearGradient(-5.0, 0, 7.0, 0);
      faceGrad.addColorStop(0.0, v.skinBack);
      faceGrad.addColorStop(0.5, v.skinMid);
      faceGrad.addColorStop(1.0, v.skinLight);
      ctx.fillStyle = faceGrad;
    }

    ctx.beginPath();
    if (isFemale) {
      ctx.moveTo(-4.0, 2.0);
      ctx.quadraticCurveTo(-5.8, 0.1, -5.5, -2.9);
      ctx.quadraticCurveTo(-5.0, -7.0, -1.0, -7.0);
      ctx.quadraticCurveTo(2.7, -6.8, 3.9, -5.0);
      ctx.lineTo(4.0, -3.4);
      ctx.quadraticCurveTo(5.9, -1.5, 5.7, -0.8);
      ctx.lineTo(4.5, -0.3);
      ctx.quadraticCurveTo(5.0, 0.4, 4.7, 0.9);
      ctx.quadraticCurveTo(5.0, 1.6, 4.5, 2.1);
      ctx.quadraticCurveTo(4.2, 3.9, 2.8, 4.4);
      ctx.quadraticCurveTo(0.2, 4.0, -3.0, 3.0);
    } else {
      ctx.moveTo(-4.6, 2.5);
      ctx.quadraticCurveTo(-6.4, 0.2, -6.0, -2.8);
      ctx.quadraticCurveTo(-5.4, -7.2, -1.2, -7.2);
      ctx.quadraticCurveTo(2.8, -7.0, 4.2, -5.2);
      ctx.lineTo(4.4, -3.4);
      ctx.lineTo(6.8, -1.0);
      ctx.lineTo(5.1, -0.4);
      ctx.lineTo(5.5, 0.6);
      ctx.lineTo(4.9, 1.4);
      ctx.lineTo(5.3, 2.3);
      ctx.lineTo(4.3, 4.8);
      ctx.lineTo(0.2, 4.4);
      ctx.lineTo(-3.5, 3.8);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    const hasHelmet = !!(p.hasHelmet || v.hasHelmet);
    const hairPal = getHairPalette(v.hairColor || v.hairColor0 || '#18181b');

    const rawHeadgear = String((v && v.headgearStyle) || 'none').toLowerCase();
    const isBalaclava = (rawHeadgear === 'balaclava');

    // Malzowina uszna (ukrywana gdy zalozona jest pelna kominiarka)
    if (!isBalaclava) {
      ctx.fillStyle = v.skinBack;
      ctx.beginPath();
      ctx.ellipse(-2.6, -0.6, isFemale ? 1.35 : 1.6, isFemale ? 1.95 : 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = v.skinDark;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(-2.5, -0.6, isFemale ? 0.92 : 1.1, 0.4 * Math.PI, 1.7 * Math.PI, false);
      ctx.stroke();
    }

    // Zarost twarzy (rysowany pod wlosami)
    drawCharacterFacialHairProfile(ctx, v, hasHelmet);

    // Wlosy i fryzura
    drawCharacterHairProfile(ctx, p, v, currentFacingDir, pose.torsoTilt, pose.headPitch, hasHelmet);
    drawCharacterHairOverEarProfile(ctx, v, hairPal, hasHelmet);

    // Nakrycie glowy
    drawCharacterHeadgearProfile(ctx, p, v, hasHelmet, currentFacingDir, pose.torsoTilt, pose.headPitch);

    // 2. MODULARNE NAKRYCIE GLOWY: HELM BALISTYCZNY FAST
    const isJuggernautHelmet = !!(hasHelmet && p.isJuggernaut && !p.isZombie);
    if (hasHelmet && !isJuggernautHelmet) {
      if (p.isZombie) {
        ctx.fillStyle = v.helmetColor || '#27272a';
      } else {
        const helmGrad = ctx.createLinearGradient(-6.0, -11.0, 6.0, -2.0);
        helmGrad.addColorStop(0.0, '#18181b');
        helmGrad.addColorStop(0.5, v.helmetColor || '#27272a');
        helmGrad.addColorStop(1.0, '#09090b');
        ctx.fillStyle = helmGrad;
      }

      ctx.beginPath();
      ctx.moveTo(-5.5, -1.8);
      ctx.lineTo(-6.8, -6.5);
      ctx.quadraticCurveTo(-6.5, -10.5, -1.2, -10.8);
      ctx.quadraticCurveTo(4.5, -10.5, 5.5, -6.2);
      ctx.lineTo(4.8, -3.2);
      ctx.lineTo(2.0, -3.5);
      ctx.quadraticCurveTo(-1.0, -3.0, -5.5, -1.8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 1.0;
      ctx.stroke();

      // Montaz czolowy noktowizora (NVG Shroud)
      ctx.fillStyle = '#52525b';
      ctx.fillRect(4.4, -7.5, 1.5, 3.2);
      ctx.strokeStyle = '#71717a';
      ctx.lineWidth = 0.6;
      ctx.strokeRect(4.4, -7.5, 1.5, 3.2);

      // Boczna szyna montazowa ARC Rail
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-4.5, -5.0, 6.5, 1.6);

      // Pasek podbrodkowy (Chinstrap)
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-2.5, -1.5);
      ctx.lineTo(2.5, 3.6);
      ctx.stroke();
    }

    const eyeCenterX = 2.7;
    const eyeCenterY = -2.1;

    let lookX = 0.55;
    let lookY = 0.0;

    if (!p.isDead && !p.isRolling) {
      const lookAngle = resolveLocalAimPitch(p, currentFacingDir, hipX, hipY - 24);
      const relAngle = lookAngle - (pose.torsoTilt * currentFacingDir) - pose.headPitch;
      lookX = Math.cos(relAngle) * 0.65;
      lookY = Math.sin(relAngle) * 0.45;
    }

    if (v.isZombieVisuals || p.isZombie) {
      // Martwe podkrazone oczodoly i zolte swiecace slepia
      ctx.fillStyle = 'rgba(20, 32, 20, 0.88)';
      ctx.beginPath();
      ctx.ellipse(eyeCenterX, eyeCenterY, 2.0, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(eyeCenterX + lookX * 0.3, eyeCenterY + lookY * 0.3, 1.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(eyeCenterX + lookX * 0.3, eyeCenterY + lookY * 0.3, 0.55, 0, Math.PI * 2);
      ctx.fill();

      // Ciemna krew splywajaca ze szczeki/kacika ust
      ctx.fillStyle = '#580808';
      ctx.beginPath();
      ctx.moveTo(1.8, 1.8);
      ctx.lineTo(4.2, 2.2);
      ctx.lineTo(3.2, 5.0);
      ctx.lineTo(2.4, 4.2);
      ctx.lineTo(2.0, 5.4);
      ctx.closePath();
      ctx.fill();

      // Animacja otwieranej i klapiacej szczeki zombie
      let jawOpen = 0;
      if (p.biteWindupTimer && p.biteWindupTimer > 0) {
        jawOpen = Math.min(1.0, Math.max(0, 1 - (p.biteWindupTimer / 0.30)));
      } else if (p.attackAnim && p.attackAnim > 0) {
        const atkDur = 0.45;
        const u = Math.max(0, Math.min(1, 1 - (p.attackAnim / atkDur)));
        jawOpen = u < 0.25 ? (1 - u / 0.25) : (u < 0.65 ? 0.25 + Math.abs(Math.sin(u * 32)) * 0.4 : 0);
      }

      if (jawOpen > 0.08) {
        const mouthTopY = 0.8;
        const mouthBottomY = 2.4 + jawOpen * 1.9;

        ctx.fillStyle = '#3b0707';
        ctx.fillRect(2.6, mouthTopY, 2.6, mouthBottomY - mouthTopY);

        ctx.strokeStyle = '#180202';
        ctx.lineWidth = 0.6;
        ctx.strokeRect(2.6, mouthTopY, 2.6, mouthBottomY - mouthTopY);

        ctx.fillStyle = '#fefce8';
        ctx.fillRect(3.0, mouthTopY, 0.8, 0.9);
        ctx.fillRect(4.2, mouthTopY, 0.8, 0.7);
        ctx.fillRect(3.4, mouthBottomY - 0.8, 0.8, 0.8);
        ctx.fillRect(4.4, mouthBottomY - 0.7, 0.8, 0.7);
      }
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(eyeCenterX, eyeCenterY, isFemale ? 1.62 : 1.5, isFemale ? 1.12 : 1.0, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(eyeCenterX + lookX, eyeCenterY + lookY, isFemale ? 0.78 : 0.72, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(eyeCenterX + lookX * 0.5 + 0.25, eyeCenterY + lookY * 0.5 - 0.25, 0.35, 0, Math.PI * 2);
      ctx.fill();

      if (isFemale) {
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(eyeCenterX - 1.62, eyeCenterY - 0.30);
        ctx.quadraticCurveTo(eyeCenterX, eyeCenterY - 1.24, eyeCenterX + 1.56, eyeCenterY - 0.48);
        ctx.moveTo(eyeCenterX - 1.52, eyeCenterY - 0.30);
        ctx.lineTo(eyeCenterX - 2.25, eyeCenterY - 0.92);
        ctx.stroke();
        // Subtelny naturalny akcent ust
        ctx.strokeStyle = 'rgba(136, 58, 66, 0.58)';
        ctx.lineWidth = 0.78;
        ctx.beginPath();
        ctx.moveTo(3.4, 1.0);
        ctx.quadraticCurveTo(4.2, 1.22, 4.7, 0.88);
        ctx.stroke();
      }
    }

    ctx.strokeStyle = hairPal.dark;
    ctx.lineWidth = isFemale ? 0.68 : 1.1;
    ctx.beginPath();
    if (isFemale) {
      ctx.moveTo(1.25, -3.35);
      ctx.quadraticCurveTo(2.85, -4.05, 4.2, -3.5);
    } else {
      ctx.moveTo(1.4, -3.3);
      ctx.lineTo(4.4, -3.5);
    }
    ctx.stroke();

    // Rany na twarzy w profilu (tylko na odslonietej twarzy)
    if (!isBalaclava && !p.isZombie) {
      drawHeadWoundsProfile(ctx, dmgRatio);
    }

    // Maska na twarz, okulary przeciwsloneczne lub chusta
    drawCharacterMaskProfile(ctx, p, v, hasHelmet, currentFacingDir, pose.torsoTilt, pose.headPitch);

    // Pelny helm szturmowy EOD / Altyn z przylbica i wizjerem Juggernauta
    if (isJuggernautHelmet) {
      drawJuggernautHelmetProfile(ctx);
    }
  } else if (isLookingAway) {
    const headKick = (!p.isDead && !p.isZombie) ? (p.recoilHeadKick || 0) : 0;
    ctx.rotate((pose.headPitch + headKick) * 0.5);

    if (p.isZombie) {
      ctx.fillStyle = v.skinMid || '#4a5d4e';
    } else {
      const headBackGrad = ctx.createLinearGradient(-4.8, -8.0, 4.8, 4.0);
      headBackGrad.addColorStop(0.0, v.skinBack);
      headBackGrad.addColorStop(0.5, v.skinMid);
      headBackGrad.addColorStop(1.0, v.skinLight);
      ctx.fillStyle = headBackGrad;
    }

    ctx.beginPath();
    ctx.ellipse(0, -1.5, 4.9, 5.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    const hasHelmet = !!(p.hasHelmet || v.hasHelmet);
    drawCharacterHairFrontOrBack(ctx, v, true, hasHelmet);

    if (hasHelmet && p.isJuggernaut && !p.isZombie) {
      drawJuggernautHelmetBack(ctx);
    } else if (hasHelmet) {
      if (p.isZombie) {
        ctx.fillStyle = v.helmetColor || '#27272a';
      } else {
        const helmBackGrad = ctx.createLinearGradient(-5.5, -9.0, 5.5, 0);
        helmBackGrad.addColorStop(0.0, '#18181b');
        helmBackGrad.addColorStop(0.5, v.helmetColor || '#27272a');
        helmBackGrad.addColorStop(1.0, '#09090b');
        ctx.fillStyle = helmBackGrad;
      }

      ctx.beginPath();
      ctx.arc(0, -2.0, 5.5, Math.PI * 0.85, Math.PI * 0.15, true);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 1.0;
      ctx.stroke();

      ctx.fillStyle = '#09090b';
      ctx.fillRect(-2.5, -4.5, 5.0, 2.0);
      ctx.fillStyle = '#52525b';
      ctx.beginPath();
      ctx.arc(0, -1.0, 1.0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!p.isZombie) {
      drawHeadWoundsAway(ctx, dmgRatio);
    }
  } else {
    const headKick = (!p.isDead && !p.isZombie) ? (p.recoilHeadKick || 0) : 0;
    ctx.rotate((pose.headPitch + headKick) * 0.5);

    if (p.isZombie) {
      ctx.fillStyle = v.skinMid || '#4a5d4e';
    } else {
      const faceFrontGrad = ctx.createLinearGradient(-4.8, -6.0, 4.8, 6.0);
      faceFrontGrad.addColorStop(0.0, v.skinBack);
      faceFrontGrad.addColorStop(0.5, v.skinMid);
      faceFrontGrad.addColorStop(1.0, v.skinLight);
      ctx.fillStyle = faceFrontGrad;
    }

    ctx.beginPath();
    ctx.ellipse(0, -0.6, 4.8, 5.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    const hasHelmet = !!(p.hasHelmet || v.hasHelmet);
    const hairPal = getHairPalette(v.hairColor || v.hairColor0 || '#18181b');
    drawCharacterHairFrontOrBack(ctx, v, false, hasHelmet);

    const isJuggernautFrontHelm = !!(hasHelmet && p.isJuggernaut && !p.isZombie);
    if (isJuggernautFrontHelm) {
      drawJuggernautHelmetFront(ctx);
    } else {
      if (hasHelmet) {
        if (p.isZombie) {
          ctx.fillStyle = v.helmetColor || '#27272a';
        } else {
          const helmFrontGrad = ctx.createLinearGradient(-5.5, -8.0, 5.5, 0);
          helmFrontGrad.addColorStop(0.0, '#18181b');
          helmFrontGrad.addColorStop(0.5, v.helmetColor || '#27272a');
          helmFrontGrad.addColorStop(1.0, '#09090b');
          ctx.fillStyle = helmFrontGrad;
        }

        ctx.beginPath();
        ctx.arc(0, -1.8, 5.4, Math.PI * 0.9, Math.PI * 0.1, true);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.0;
        ctx.stroke();

        ctx.fillStyle = '#52525b';
        ctx.fillRect(-1.4, -6.0, 2.8, 2.4);
      }

      if (v.isZombieVisuals || p.isZombie) {
        ctx.fillStyle = 'rgba(20, 32, 20, 0.88)';
        ctx.beginPath();
        ctx.ellipse(-2.0, -1.5, 1.8, 1.4, 0, 0, Math.PI * 2);
        ctx.ellipse(2.0, -1.5, 1.8, 1.4, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(-2.0, -1.5, 0.9, 0, Math.PI * 2);
        ctx.arc(2.0, -1.5, 0.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(-2.0, -1.5, 0.45, 0, Math.PI * 2);
        ctx.arc(2.0, -1.5, 0.45, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#580808';
        ctx.beginPath();
        ctx.moveTo(-1.5, 2.2);
        ctx.lineTo(1.5, 2.2);
        ctx.lineTo(1.2, 4.6);
        ctx.lineTo(0.2, 3.2);
        ctx.lineTo(-0.8, 4.8);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(-2.0, -1.5, 1.2, 0.8, 0, 0, Math.PI * 2);
        ctx.ellipse(2.0, -1.5, 1.2, 0.8, 0, 0, Math.PI * 2);
        ctx.fill();

        const pupilShift = p._isFrontShowcase ? 0 : 0.2;
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-2.0 + pupilShift, -1.5, 0.55, 0, Math.PI * 2);
        ctx.arc(2.0 + pupilShift, -1.5, 0.55, 0, Math.PI * 2);
        ctx.fill();
      }

      const isFemaleFront = !!(v && (v.isFemale || v.gender === 'female') && !p.isZombie);
      ctx.strokeStyle = hairPal.dark;
      ctx.lineWidth = isFemaleFront ? 0.75 : 0.9;
      ctx.beginPath();
      if (isFemaleFront) {
        ctx.moveTo(-3.2, -2.6);
        ctx.quadraticCurveTo(-2.0, -3.1, -0.9, -2.5);
        ctx.moveTo(3.2, -2.6);
        ctx.quadraticCurveTo(2.0, -3.1, 0.9, -2.5);
      } else {
        ctx.moveTo(-3.2, -2.8);
        ctx.lineTo(-0.8, -2.5);
        ctx.moveTo(3.2, -2.8);
        ctx.lineTo(0.8, -2.5);
      }
      ctx.stroke();

      if (!p.isZombie) {
        drawHeadWoundsFront(ctx, dmgRatio);
      }
    }
  }

  // Legendarna aureola (Serafin / Cyber-Ronin) lewitujaca nad glowa / helmem
  if (!p.isZombie && v && (v.headSkin === 'archangel_halo' || v.headSkin === 'ronin_halo') && (!p.isDead || p.hasHead)) {
    const hasHelmetVisual = Boolean(activeCostumeId || (p.hasHelmet && (p.helmetHits === undefined || p.helmetHits > 0)) || v.hasHelmet);
    drawArchangelHalo(ctx, p, v, hasHelmetVisual);
  }

  ctx.restore();

  // OZDOBA SZYI I KLATKI PIERSIOWEJ (ukrywana gdy zalozony jest pelny kostium opancerzony)
  if (!p.isZombie && !activeCostumeId && isNearProfile && (!p.isDead || p.hasHead)) {
    const headBobOffset = (p.headBob || 0);
    const neckBaseX = (p.isProne && !p.isDead) ? -2.0 * currentFacingDir : 0.0;
    const neckBaseY = (p.isProne && !p.isDead) ? -29.4 + (headBobOffset * 0.25) : -30.5 + (headBobOffset * 0.35);

    ctx.save();
    ctx.translate(neckBaseX, neckBaseY);
    ctx.scale(currentFacingDir, 1);
    drawCharacterNeckProfile(ctx, p, v, currentFacingDir, pose.torsoTilt, 0);
    ctx.restore();
  }
}
