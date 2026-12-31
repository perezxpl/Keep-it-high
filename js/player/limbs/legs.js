// =========================================================================
// PLAYER/LIMBS/LEGS.JS - RENDEROWANIE NOG 2.5D IK, SPODNI, BUTOW I KABUR
// =========================================================================

import {
  solve2BoneIK,
  lerpAngle,
  IDLE_LEG_SOFT_ZONE,
  IDLE_REAR_LEG_SOFT_ZONE,
  IDLE_REAR_LEG_MAX_REACH_RATIO
} from '../ik.js';

// Wspoldzielony bufor wynikowy dla kata kostki i ugiecia palcow (zero alokacji na klatke)
const _bootPoseOut = {
  targetEffAnkle: 0,
  targetLocalFootAngle: 0,
  targetToeBend: 0,
  targetFlex: 0
};

function wrapAnglePi(a) {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

function isGroundedStandingIdleLeg(playerRef) {
  return !!(
    playerRef &&
    !playerRef.isDead &&
    !playerRef.isZombie &&
    !playerRef.isRolling &&
    !playerRef.isProne &&
    !playerRef.isCrouching &&
    playerRef.gaitMode === 'IDLE' &&
    playerRef.onGround !== false &&
    !playerRef.isJumping &&
    !(playerRef.staggerTimer > 0) &&
    !playerRef.isJumpCharging &&
    !(playerRef.kickMode === 'SPARTAN' && playerRef.kickState !== 'IDLE') &&
    playerRef.kickState !== 'SWING' &&
    !playerRef.isCharging &&
    !playerRef.isGroundSlamming &&
    !((playerRef.turboIntensity || 0) > 0.05)
  );
}

/**
 * Wylicza docelowy kat kostki (w ukladzie swiata) oraz kat ugiecia palcow (toeBend / flex).
 * W kucaniu (poza p.isRolling) stosuje anatomiczne ograniczenie stawu skokowego sterowane
 * realnym katem piszczeli (knee -> ankle) wzgledem normalnej do podloza/zbocza:
 *   - |shinLean| <= ~18 deg: cala podeszwa lezy plasko na zboczu (heelLift = 0, toeBend = 0)
 *   - shinLean > ~18 deg (gleboki przysiad / zakrok): pieta automatycznie unosi sie z lydka
 *     (do ~1.06 rad / ~61 deg), a palce zginaja sie w przegubie srodstopia (toeBend = -heelLift),
 *     tak by przod podeszwy pozostawal plasko na zboczu (localFootAngle + toeBend === localSlope)
 *   - faza swing (stopa nad ziemia): toeBend wraca do 0, a caly but podaza za kierunkiem
 *     piszczeli z naturalnym opadem czubka i wyrownuje sie do zbocza dopiero przed ladowaniem.
 * Nie modyfikuje zachowania przewrotu (p.isRolling).
 */
export function solveBootAnkleAndFlex(localShinAng, ankleRot, facing, playerRef, targetFootY, toeBendHint = null, swingFactorHint = null) {
  const f = (facing < 0 ? -1 : 1);
  const isSpecialKick = !!(playerRef && (playerRef.kickState === 'SWING' || playerRef.isCharging));

  let targetEffAnkle = ankleRot;
  let targetLocalFootAngle = (Number.isFinite(ankleRot) ? ankleRot : 0) * f;
  let targetToeBend = 0;
  let targetFlex = 0;

  if (playerRef && playerRef.isDead) {
    targetEffAnkle = ankleRot;
    targetLocalFootAngle = (Number.isFinite(ankleRot) ? ankleRot : 0) * f;
    targetToeBend = 0;
    targetFlex = 0;
  } else if (playerRef && playerRef.isProne) {
    targetEffAnkle = ankleRot;
    targetLocalFootAngle = (Number.isFinite(ankleRot) ? ankleRot : 0) * f;
    const ankleMag = Math.abs(ankleRot);
    targetFlex = Math.max(0.45, Math.min(0.95, (ankleMag - 0.85) * 1.35));
    targetToeBend = -targetFlex;
  } else if (isSpecialKick && Math.abs(ankleRot) > 1.1) {
    targetEffAnkle = ankleRot;
    targetLocalFootAngle = (Number.isFinite(ankleRot) ? ankleRot : 0) * f;
    targetToeBend = 0;
    targetFlex = 0;
  } else if (playerRef && playerRef.isRolling) {
    // Przewrot: w DIVE stopa lekko obciagnieta wzdluz piszczeli (plantarflexja),
    // w ROLL zachowana formula bazowa kostki bez zginania palcow (toeBend = 0)
    const shinPerp = localShinAng - Math.PI / 2;
    const localAnkleBias = (Number.isFinite(ankleRot) ? ankleRot : 0) * f;
    const ankleScale = (playerRef.rollStage === 'DIVE') ? 1.0 : 0.28;
    const localFootAngle = shinPerp + localAnkleBias * ankleScale;
    targetLocalFootAngle = localFootAngle;
    targetEffAnkle = localFootAngle * f;
    targetToeBend = 0;
    targetFlex = 0;
  } else if (playerRef && !playerRef.isRolling && ((playerRef.turboIntensity || 0) > 0.05 || (!playerRef.onGround && Math.abs(playerRef.turboBodyAngle || 0) > 0.22))) {
    // Iron Man Turbo: plantarflexed aerodynamic boots aligned cleanly along shins (toeBend = 0)
    const shinPerp = localShinAng - Math.PI / 2;
    const localAnkleBias = (Number.isFinite(ankleRot) ? ankleRot : 0) * f;
    const localFootAngle = shinPerp + localAnkleBias * 0.85;
    targetLocalFootAngle = localFootAngle;
    targetEffAnkle = localFootAngle * f;
    targetToeBend = 0;
    targetFlex = 0;
  } else if (playerRef && !playerRef.isRolling && (
    playerRef.isCrouching ||
    playerRef.gaitMode === 'CROUCH' ||
    playerRef.gaitMode === 'CROUCH_WALK'
  )) {
    const rawSlope = (playerRef.pose && Number.isFinite(playerRef.pose.groundSlopeAngle))
      ? playerRef.pose.groundSlopeAngle
      : (Number.isFinite(playerRef.groundSlopeAngle)
        ? playerRef.groundSlopeAngle
        : (Number.isFinite(playerRef.groundSlope) ? Math.atan(playerRef.groundSlope) : 0));
    const worldSlope = Math.max(-0.62, Math.min(0.62, rawSlope));
    const localSlope = worldSlope * f;
    const localTrajAnkle = (Number.isFinite(ankleRot) ? ankleRot : 0) * f;

    // Realne odchylenie piszczeli od normalnej do podloza/zbocza (z bezpiecznym zawinieciem w (-PI, PI])
    const safeShinAng = Number.isFinite(localShinAng) ? localShinAng : (Math.PI * 0.5);
    const shinLean = wrapAnglePi((safeShinAng - Math.PI * 0.5) - localSlope);

    // Wyznacz udzial fazy powietrznej swing (0 = stopa na ziemi, 1 = wyraznie w powietrzu)
    let swingFactor = 0;
    if (typeof swingFactorHint === 'number' && Number.isFinite(swingFactorHint)) {
      swingFactor = Math.max(0, Math.min(1, swingFactorHint));
    } else if (playerRef.onGround === false) {
      swingFactor = 1.0;
    } else {
      const groundRefY = Number.isFinite(playerRef.currentGroundY)
        ? playerRef.currentGroundY
        : (Number.isFinite(playerRef.y) ? (playerRef.y + (playerRef.h || 70)) : targetFootY);
      const plantRefY = groundRefY - 3.5;
      const slopeMargin = Math.abs(Math.tan(worldSlope)) * 15.0;
      const airLift = (plantRefY - slopeMargin) - targetFootY;
      if (airLift > 3.2) {
        swingFactor = Math.max(0, Math.min(1, (airLift - 3.2) / 3.2));
      }
    }

    // 1. REZIM PODPARCIA (GROUNDED): anatomiczne ograniczenie stawu skokowego sterowane katem lydki
    // - |shinLean| <= 0.31 rad (~18 deg): kostka w zakresie neutralnym -> cala podeszwa plasko na ziemi
    // - 0.31..0.78 rad (18-45 deg, np. gleboki przysiad na przedniej nodze): plynne uniesienie piety ~10-22 deg
    // - > 0.78 rad (> 45 deg, noga zakroczna / ostro zgieta lydka): wyrazny heel-lift az do ~1.06 rad (~61 deg)
    const dorsiLimit = 0.28;
    const deepKneeRef = 0.75;
    let shinHeelLift = 0;
    if (shinLean > dorsiLimit) {
      if (shinLean <= deepKneeRef) {
        const uDeep = (shinLean - dorsiLimit) / (deepKneeRef - dorsiLimit);
        shinHeelLift = uDeep * 0.39; // 0 -> ~22 deg
      } else {
        shinHeelLift = Math.min(1.06, 0.39 + (shinLean - deepKneeRef) * 0.96); // ~22 -> ~61 deg
      }
    }

    const trajHeelLift = localTrajAnkle > 0.04 ? Math.min(0.95, localTrajAnkle) : 0;
    let groundedHeelLift = Math.max(shinHeelLift, trajHeelLift);

    // Ochrona na stromym zboczu w dol: zachowaj naturalne podazanie za lydka bez pionowego 90 deg
    const maxDownhillHeel = Math.max(0.48, 1.26 - Math.max(0, localSlope));
    groundedHeelLift = Math.max(0, Math.min(1.06, Math.min(groundedHeelLift, maxDownhillHeel)));

    const groundedLocalFootAngle = groundedHeelLift > 0.02
      ? (localSlope + groundedHeelLift)
      : (localSlope + Math.max(-0.14, Math.min(0.02, localTrajAnkle)));
    const groundedToeBend = groundedHeelLift > 0.03 ? -groundedHeelLift : 0;

    // 2. REZIM POWIETRZNY (SWING): but podaza za piszczela z naturalnym opadem czubka, palce rozluznione
    const swingFollowOffset = Math.max(-0.35, Math.min(1.05, shinLean * 0.76 + 0.20));
    const swingLocalFootAngle = localSlope + swingFollowOffset;

    // Plynne przejscie miedzy podparciem (swingFactor=0) a wymachem w powietrzu (swingFactor=1)
    const localEffAnkle = groundedLocalFootAngle + (swingLocalFootAngle - groundedLocalFootAngle) * swingFactor;
    targetToeBend = groundedToeBend * (1.0 - swingFactor);
    if (swingFactor > 0.75) {
      targetToeBend = 0;
    }
    targetFlex = Math.max(0, -targetToeBend);

    targetLocalFootAngle = localEffAnkle;
    targetEffAnkle = localEffAnkle * f;
  } else if (isGroundedStandingIdleLeg(playerRef)) {
    // Taktyczna postawa stojacego IDLE: obie podeszwy plasko i sztywno osadzone na linii podloza / zbocza
    const rawSlope = (playerRef.pose && Number.isFinite(playerRef.pose.groundSlopeAngle))
      ? playerRef.pose.groundSlopeAngle
      : (Number.isFinite(playerRef.groundSlopeAngle)
        ? playerRef.groundSlopeAngle
        : (Number.isFinite(playerRef.groundSlope) ? Math.atan(playerRef.groundSlope) : 0));
    const worldSlope = Math.max(-0.62, Math.min(0.62, rawSlope));
    targetEffAnkle = worldSlope;
    targetLocalFootAngle = worldSlope * f;
    targetToeBend = 0;
    targetFlex = 0;
  } else {
    const shinPerp = localShinAng - Math.PI / 2;
    const heelToBall = shinPerp + (ankleRot * f * 0.28);
    targetLocalFootAngle = heelToBall;
    targetEffAnkle = heelToBall * f;

    if (heelToBall > 0.02) {
      const t = Math.min(1.0, (heelToBall - 0.02) / 0.85);
      targetFlex = (0.5 - 0.5 * Math.cos(t * Math.PI)) * 1.25;
      targetToeBend = -targetFlex;
    }
  }

  _bootPoseOut.targetEffAnkle = Number.isFinite(targetEffAnkle) ? targetEffAnkle : 0;
  _bootPoseOut.targetLocalFootAngle = Number.isFinite(targetLocalFootAngle) ? targetLocalFootAngle : 0;
  _bootPoseOut.targetToeBend = Number.isFinite(targetToeBend) ? targetToeBend : 0;
  _bootPoseOut.targetFlex = Number.isFinite(targetFlex) ? targetFlex : 0;
  return _bootPoseOut;
}
import { DEFAULT_VISUALS } from '../hair.js';
import { hasRocketBootsEquipped } from '../../classes/index.js';
import { isPantsShorts, getPantsCamoType, getPantsPalette } from '../pants.js';
import { getCamoPattern, drawCamoSplotches } from '../torso.js';
import { drawBootCollarOverPants, drawFootwear } from '../shoes.js';
import { drawRightThighPistolHolster, drawLeftThighMeleeSheath } from '../holsters.js';
import {
  drawJuggernautThighArmor,
  drawJuggernautShinArmor
} from '../juggernaut.js';
import { drawThighWounds, drawShinWounds } from './wounds.js';
import { drawCostumeThigh, drawCostumeShin } from '../renderer/costumes.js';

const _LEG_OUTLINE = '#0c1117';
const _LEG_SEAM = 'rgba(10, 14, 20, 0.52)';
const _LEG_CEL_SHADE = 'rgba(5, 8, 14, 0.22)';
const _LEG_BACK_DIM = 'rgba(4, 7, 12, 0.21)';

/**
 * Rysuje wyprofilowany taktyczny nakolannik kompozytowy w ukladzie lydki (zero alokacji, zero save/restore).
 * Obejmuje staw kolanowy z przodu (-Y) i maskuje polaczenie IK w staniu, biegu i kucaniu.
 */
function drawTacticalKneePad(ctx, muscle, isFrontLeg) {
  const m = muscle;
  // Tylny pasek mocujacy nakolannika obejmujacy kolano
  ctx.fillStyle = '#181e26';
  ctx.fillRect(0.2 * m, -3.0 * m, 2.0 * m, 6.0 * m);
  ctx.strokeStyle = 'rgba(10, 14, 20, 0.58)';
  ctx.lineWidth = 0.75;
  ctx.strokeRect(0.2 * m, -3.0 * m, 2.0 * m, 6.0 * m);

  // Twarda wyprofilowana skorupa kompozytowa na rzepce (-Y = przod kolana)
  ctx.beginPath();
  ctx.moveTo(-2.1 * m, -2.2 * m);
  ctx.lineTo(-1.1 * m, -4.1 * m);
  ctx.lineTo(2.4 * m, -4.25 * m);
  ctx.lineTo(4.2 * m, -2.9 * m);
  ctx.lineTo(3.7 * m, -0.75 * m);
  ctx.lineTo(-1.3 * m, -0.85 * m);
  ctx.closePath();
  ctx.fillStyle = '#262f3b';
  ctx.fill();

  // Dolno-boczne cieniowanie skorupy nakolannika
  ctx.fillStyle = 'rgba(5, 8, 14, 0.28)';
  ctx.beginPath();
  ctx.moveTo(-1.3 * m, -2.0 * m);
  ctx.lineTo(3.9 * m, -2.1 * m);
  ctx.lineTo(3.7 * m, -0.75 * m);
  ctx.lineTo(-1.3 * m, -0.85 * m);
  ctx.closePath();
  ctx.fill();

  // Wewnetrzny panel fazowany + ostry blik na przedniej krawedzi
  ctx.fillStyle = '#181e26';
  ctx.fillRect(-0.5 * m, -3.35 * m, 3.1 * m, 1.55 * m);

  ctx.strokeStyle = isFrontLeg ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-0.8 * m, -3.8 * m);
  ctx.lineTo(2.3 * m, -3.9 * m);
  ctx.lineTo(3.6 * m, -2.9 * m);
  ctx.stroke();

  // Mikro-nity mocujace
  ctx.fillStyle = '#64748b';
  ctx.fillRect(-0.8 * m, -1.65 * m, 0.65 * m, 0.65 * m);
  ctx.fillRect(2.7 * m, -1.65 * m, 0.65 * m, 0.65 * m);

  // Obrys zewnetrzny nakolannika
  ctx.strokeStyle = _LEG_OUTLINE;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(-2.1 * m, -2.2 * m);
  ctx.lineTo(-1.1 * m, -4.1 * m);
  ctx.lineTo(2.4 * m, -4.25 * m);
  ctx.lineTo(4.2 * m, -2.9 * m);
  ctx.lineTo(3.7 * m, -0.75 * m);
  ctx.lineTo(-1.3 * m, -0.85 * m);
  ctx.closePath();
  ctx.stroke();

  if (!isFrontLeg) {
    ctx.fillStyle = _LEG_BACK_DIM;
    ctx.fill();
  }
}

/**
 * Renderuje cala noge z 2-kostnym IK (udo, lydka, spodnie/spodenki, rany, kabury, pancerz i but)
 */
export function renderIKLeg(ctx, hipX, hipY, targetFootX, targetFootY, l1, l2, ankleRot, facing, colorThigh, colorShin, colorBoot, isFront, visuals, playerRef = null, legSide = 'right') {
  const v = visuals || DEFAULT_VISUALS;
  const isZombie = Boolean((playerRef && playerRef.isZombie) || (v && v.isZombieVisuals));

  if (isZombie && (!playerRef?.riseTimer || playerRef.riseTimer <= 0) && !playerRef?.isDead) {
    if (playerRef) {
      playerRef.isCrouching = false;
      playerRef.crouching = false;
      playerRef.crouchBlend = 0;
      playerRef.crouchFactor = 0;
      playerRef.crouchTimer = 0;
      playerRef.crouchToggled = false;
      playerRef.crouchHoldTimer = 0;
      playerRef.rollTimer = 0;
      playerRef.isProne = false;
      playerRef.staggerTimer = 0;
      if (playerRef.keys) playerRef.keys.down = false;
    }
  }

  // Zabezpieczenie dlugosci kosci i wspolrzednych IK (w tym dla Zombie)
  l1 = (typeof l1 === 'number' && !isNaN(l1) && l1 > 0) ? l1 : (playerRef?.thighLen || playerRef?.body?.thighLen || 25);
  l2 = (typeof l2 === 'number' && !isNaN(l2) && l2 > 0) ? l2 : (playerRef?.shinLen || playerRef?.body?.shinLen || 24);
  if (isNaN(targetFootX) || isNaN(targetFootY)) {
    targetFootX = hipX;
    targetFootY = hipY + l1 + l2 - 4;
  }

  const isFemale = !isZombie && Boolean(v.isFemale || v.gender === 'female' || playerRef?.gender === 'female');
  const baseMuscle = (v.muscleMult || 1.0) * (isFemale ? 0.82 : 1.0);
  const isJuggernaut = Boolean(playerRef && playerRef.isJuggernaut && !isZombie);
  const muscle = isJuggernaut ? Math.max(baseMuscle * 1.28, 1.38) : baseMuscle;
  const isSculpted = !!v.sculptedMuscles && !isFemale;
  const isFrontLeg = !!isFront;

  const legMaxHp = playerRef ? (playerRef.maxHp || 100) : 100;
  const legCurHp = playerRef ? Math.max(0, playerRef.hp ?? 100) : legMaxHp;
  const legDmgRatio = (playerRef && (playerRef.isDead || playerRef.isZombie)) ? 1.0 : Math.max(0, Math.min(1.0, 1.0 - (legCurHp / legMaxHp)));

  const isSpecialKickOrProne = !!(playerRef && (
    playerRef.isProne ||
    (playerRef.kickMode === 'SPARTAN' && playerRef.kickState !== 'IDLE') ||
    playerRef.kickState === 'SWING' ||
    (playerRef.jumpTakeoffTimer > 0 && (playerRef.jumpLaunchSpeed || 0) > 0.8)
  ));

  const safeFootY = isSpecialKickOrProne ? targetFootY : Math.max(hipY + 6, targetFootY);
  if (playerRef && playerRef.isProne && !playerRef.isDead) {
    // Projekcja 2.5D w lezeniu: skrot perspektywiczny uda i lydki przy podciaganiu kolana
    const dProne = Math.sqrt((targetFootX - hipX) ** 2 + (safeFootY - hipY) ** 2);
    const desiredTotalL = Math.min(l1 + l2, Math.sqrt(dProne * dProne + 32));
    const proneScale = Math.max(0.62, desiredTotalL / Math.max(1, l1 + l2));
    l1 = l1 * proneScale;
    l2 = l2 * proneScale;
  }
  const isIdleLeg = !isSpecialKickOrProne && isGroundedStandingIdleLeg(playerRef);
  const isRearIdleBraceLeg = isIdleLeg && (legSide !== 'left');
  const legSoftZone = isRearIdleBraceLeg ? IDLE_REAR_LEG_SOFT_ZONE : (isIdleLeg ? IDLE_LEG_SOFT_ZONE : 2.4);
  const legMaxReachRatio = isRearIdleBraceLeg ? IDLE_REAR_LEG_MAX_REACH_RATIO : 0.998;
  const ik = solve2BoneIK(hipX, hipY, targetFootX, safeFootY, l1, l2, facing, -1, isSpecialKickOrProne, legSoftZone, legMaxReachRatio);
  const thighAng = Math.atan2(ik.kneeY - hipY, ik.kneeX - hipX);
  const shinAng = Math.atan2(ik.footY - ik.kneeY, ik.footX - ik.kneeX);

  // UDO - BOJOWKI CARGO PMC (zwezany profil anatomiczny, cel-shading + rim light, ZERO gradientow)
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(thighAng);
  if (facing < 0) ctx.scale(1, -1);

  const activeCostumeId = (!isZombie && v && v.costumeSkin) ? v.costumeSkin : null;
  const thighHalfH = (isFemale ? 4.45 : 4.25) * muscle;
  const kneeFrontY = -2.95 * muscle;
  const kneeBackY = 2.75 * muscle;
  const pantsStyle = v.pantsStyle || 'cargo_long';
  const pantsColor = v.pantsColor || (isFrontLeg ? v.legThighFront : v.legThighBack) || '#18181b';
  const pantsCamo = getPantsCamoType(pantsStyle);
  const pantsPal = getPantsPalette(pantsColor);
  const isShorts = isPantsShorts(pantsStyle);
  const shoesStyle = v.shoesStyle || 'combat_boots';
  const shoesColor = v.shoesColor || colorBoot || v.bootColor || '#18181b';
  const outerLegLW = isFrontLeg ? 1.75 : 1.55;
  const rimCol = isFrontLeg ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.06)';

  if (activeCostumeId) {
    drawCostumeThigh(ctx, l1, thighHalfH, muscle, isFrontLeg, activeCostumeId);
  } else if (isShorts) {
    // 1. KROTKIE SPODENKI BOJOWKI
    const shortsEnd = l1 * 0.88;
    const shortsCuffHalfW = thighHalfH * 1.06;

    const skinBase = isZombie ? (v.skinMid || '#4a5d4e') : (isFrontLeg ? (v.skinMid || '#f5b078') : (v.skinBack || '#de935e'));
    ctx.beginPath();
    ctx.moveTo(shortsEnd - 2.5, -2.85 * muscle);
    ctx.lineTo(l1, kneeFrontY * 0.92);
    ctx.lineTo(l1, kneeBackY * 0.92);
    ctx.lineTo(shortsEnd - 2.5, 2.65 * muscle);
    ctx.closePath();
    ctx.fillStyle = skinBase;
    ctx.fill();

    // Tylny cien na odslonietym udzie pod spodenkami
    ctx.fillStyle = _LEG_CEL_SHADE;
    ctx.fillRect(shortsEnd - 1.5, 0.3 * muscle, l1 - shortsEnd + 1.5, 2.2 * muscle);

    if (!isFrontLeg) {
      ctx.fillStyle = _LEG_BACK_DIM;
      ctx.fill();
    }

    ctx.strokeStyle = _LEG_OUTLINE;
    ctx.lineWidth = outerLegLW - 0.15;
    ctx.beginPath();
    ctx.moveTo(shortsEnd - 0.5, -2.85 * muscle);
    ctx.lineTo(l1, kneeFrontY * 0.92);
    ctx.moveTo(l1, kneeBackY * 0.92);
    ctx.lineTo(shortsEnd - 0.5, 2.65 * muscle);
    ctx.stroke();

    ctx.fillStyle = 'rgba(5, 8, 14, 0.45)';
    ctx.beginPath();
    ctx.ellipse(shortsEnd, 0, 1.5, shortsCuffHalfW, 0, 0, Math.PI * 2);
    ctx.fill();

    const traceShorts = () => {
      ctx.beginPath();
      ctx.moveTo(0, thighHalfH * 1.04);
      ctx.quadraticCurveTo(-thighHalfH * 0.42, 0, 0, -thighHalfH * 1.04);
      ctx.bezierCurveTo(
        l1 * 0.28, -thighHalfH * 1.08,
        l1 * 0.62, -shortsCuffHalfW * 1.02,
        shortsEnd, -shortsCuffHalfW
      );
      ctx.lineTo(shortsEnd, shortsCuffHalfW);
      ctx.bezierCurveTo(
        l1 * 0.62, shortsCuffHalfW * 1.02,
        l1 * 0.28, thighHalfH * 1.04,
        0, thighHalfH * 1.04
      );
      ctx.closePath();
    };

    traceShorts();

    if (pantsCamo) {
      const pat = getCamoPattern(pantsCamo, ctx);
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fill();
      } else {
        ctx.save();
        ctx.clip();
        drawCamoSplotches(ctx, pantsCamo, 0, -shortsCuffHalfW * 1.05, shortsEnd, shortsCuffHalfW * 1.05);
        ctx.restore();
        traceShorts();
      }
    } else {
      ctx.fillStyle = pantsPal.base || '#27272a';
      ctx.fill();
    }

    // Cel-shading po tylnej (+Y) stronie spodenek
    ctx.fillStyle = _LEG_CEL_SHADE;
    ctx.beginPath();
    ctx.moveTo(0, thighHalfH * 0.12);
    ctx.lineTo(shortsEnd, shortsCuffHalfW * 0.14);
    ctx.lineTo(shortsEnd, shortsCuffHalfW);
    ctx.bezierCurveTo(l1 * 0.62, shortsCuffHalfW * 1.02, l1 * 0.28, thighHalfH * 1.04, 0, thighHalfH * 1.04);
    ctx.closePath();
    ctx.fill();

    if (!isFrontLeg) {
      traceShorts();
      ctx.fillStyle = _LEG_BACK_DIM;
      ctx.fill();
    }

    // Rim light po przedniej (-Y) krawedzi uda
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(2.4, -thighHalfH * 0.88);
    ctx.quadraticCurveTo(l1 * 0.45, -thighHalfH * 0.94, shortsEnd - 1.2, -shortsCuffHalfW * 0.86);
    ctx.stroke();

    // Zewnetrzny kontur spodenek
    ctx.strokeStyle = _LEG_OUTLINE;
    ctx.lineWidth = outerLegLW;
    ctx.beginPath();
    ctx.moveTo(3.2, -thighHalfH * 1.02);
    ctx.bezierCurveTo(
      l1 * 0.28, -thighHalfH * 1.08,
      l1 * 0.62, -shortsCuffHalfW * 1.02,
      shortsEnd, -shortsCuffHalfW
    );
    ctx.lineTo(shortsEnd, shortsCuffHalfW);
    ctx.bezierCurveTo(
      l1 * 0.62, shortsCuffHalfW * 1.02,
      l1 * 0.28, thighHalfH * 1.04,
      3.4, thighHalfH * 0.98
    );
    ctx.stroke();

    // Mankiet nogawki i cienkie szwy wewnetrzne
    const hemX = shortsEnd - 2.3;
    ctx.fillStyle = 'rgba(5, 8, 14, 0.16)';
    ctx.fillRect(hemX, -shortsCuffHalfW + 0.4, 2.2, shortsCuffHalfW * 2 - 0.8);
    ctx.strokeStyle = _LEG_SEAM;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(hemX, -shortsCuffHalfW + 0.4);
    ctx.lineTo(hemX, shortsCuffHalfW - 0.4);
    ctx.moveTo(l1 * 0.14, -thighHalfH * 0.50);
    ctx.quadraticCurveTo(l1 * 0.22, -thighHalfH * 0.08, l1 * 0.18, thighHalfH * 0.42);
    ctx.stroke();

    // Kieszen cargo na zewnetrznej stronie uda
    const pocketX = l1 * 0.23;
    const pocketW = l1 * 0.44;
    const pocketH = thighHalfH * 0.72;
    ctx.fillStyle = 'rgba(5, 8, 14, 0.22)';
    ctx.fillRect(pocketX + 0.7, -pocketH + 0.7, pocketW, pocketH * 1.75);
    ctx.fillStyle = pantsCamo ? 'rgba(0, 0, 0, 0.18)' : pantsPal.base;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(pocketX, -pocketH, pocketW, pocketH * 1.75, 0.7);
    else ctx.rect(pocketX, -pocketH, pocketW, pocketH * 1.75);
    ctx.fill();
    ctx.strokeStyle = _LEG_SEAM;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Klapa kieszeni cargo z subtelnym szwem i blikiem
    ctx.fillStyle = 'rgba(10, 14, 20, 0.34)';
    ctx.fillRect(pocketX - 0.3, -pocketH - 0.9, pocketW + 0.6, 2.2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(pocketX + 0.2, -pocketH - 0.7, pocketW - 0.4, 0.45);
    ctx.strokeStyle = _LEG_SEAM;
    ctx.lineWidth = 0.75;
    ctx.strokeRect(pocketX - 0.3, -pocketH - 0.9, pocketW + 0.6, 2.2);
  } else {
    // 2. DLUGIE BOJOWKI CARGO (szersze udo zwezajace sie ku kolanu)
    const traceThigh = () => {
      ctx.beginPath();
      ctx.moveTo(0, thighHalfH * 1.05);
      ctx.quadraticCurveTo(-thighHalfH * 0.42, 0, 0, -thighHalfH * 1.05);
      ctx.bezierCurveTo(
        l1 * 0.30, -thighHalfH * 1.08,
        l1 * 0.66, -thighHalfH * 0.94,
        l1 - 2.0, -thighHalfH * 0.74
      );
      ctx.quadraticCurveTo(l1 - 0.6, kneeFrontY * 1.04, l1, kneeFrontY);
      ctx.lineTo(l1, kneeBackY);
      ctx.quadraticCurveTo(l1 - 0.9, thighHalfH * 0.72, l1 - 2.6, thighHalfH * 0.84);
      ctx.bezierCurveTo(
        l1 * 0.64, thighHalfH * 0.98,
        l1 * 0.28, thighHalfH * 1.00,
        0, thighHalfH * 1.05
      );
      ctx.closePath();
    };

    traceThigh();

    if (pantsCamo) {
      const pat = getCamoPattern(pantsCamo, ctx);
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fill();
      } else {
        ctx.save();
        ctx.clip();
        drawCamoSplotches(ctx, pantsCamo, 0, -thighHalfH * 1.08, l1, thighHalfH * 1.08);
        ctx.restore();
        traceThigh();
      }
    } else {
      ctx.fillStyle = pantsPal.base || '#27272a';
      ctx.fill();
    }

    // Kierunkowy cel-shading 2D po tylnej (+Y) stronie uda
    ctx.fillStyle = _LEG_CEL_SHADE;
    ctx.beginPath();
    ctx.moveTo(0, thighHalfH * 0.12);
    ctx.lineTo(l1, kneeBackY * 0.16);
    ctx.lineTo(l1, kneeBackY);
    ctx.quadraticCurveTo(l1 - 0.9, thighHalfH * 0.72, l1 - 2.6, thighHalfH * 0.84);
    ctx.bezierCurveTo(l1 * 0.64, thighHalfH * 0.98, l1 * 0.28, thighHalfH * 1.00, 0, thighHalfH * 1.05);
    ctx.closePath();
    ctx.fill();

    // Przyciemnienie glebi dla dalszej (tylnej) nogi
    if (!isFrontLeg) {
      traceThigh();
      ctx.fillStyle = _LEG_BACK_DIM;
      ctx.fill();
    }

    // Rim light po przedniej (-Y) krawedzi uda
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(2.4, -thighHalfH * 0.88);
    ctx.bezierCurveTo(l1 * 0.34, -thighHalfH * 0.92, l1 * 0.66, -thighHalfH * 0.80, l1 - 2.2, kneeFrontY * 0.88);
    ctx.stroke();

    // Zewnetrzny kontur uda (grafit 1.75 px)
    ctx.strokeStyle = _LEG_OUTLINE;
    ctx.lineWidth = outerLegLW;
    ctx.beginPath();
    ctx.moveTo(3.2, -thighHalfH * 1.02);
    ctx.bezierCurveTo(
      l1 * 0.36, -thighHalfH * 1.07,
      l1 * 0.68, -thighHalfH * 0.94,
      l1 - 2.0, -thighHalfH * 0.74
    );
    ctx.quadraticCurveTo(l1 - 0.6, kneeFrontY * 1.04, l1, kneeFrontY);
    ctx.moveTo(l1, kneeBackY);
    ctx.quadraticCurveTo(l1 - 0.9, thighHalfH * 0.72, l1 - 2.6, thighHalfH * 0.84);
    ctx.bezierCurveTo(
      l1 * 0.64, thighHalfH * 0.98,
      l1 * 0.34, thighHalfH * 0.98,
      3.4, thighHalfH * 0.98
    );
    ctx.stroke();

    // Cienkie szwy wewnetrzne i faldy nad kolanem
    ctx.strokeStyle = _LEG_SEAM;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(l1 * 0.14, -thighHalfH * 0.52);
    ctx.quadraticCurveTo(l1 * 0.22, -thighHalfH * 0.08, l1 * 0.18, thighHalfH * 0.42);
    ctx.moveTo(l1 * 0.76, thighHalfH * 0.68);
    ctx.quadraticCurveTo(l1 * 0.84, thighHalfH * 0.18, l1 * 0.90, -thighHalfH * 0.22);
    ctx.stroke();

    // Kieszen cargo na zewnetrznej stronie uda z delikatnym szwem klapy
    const pocketX = l1 * 0.24;
    const pocketW = l1 * 0.46;
    const pocketH = thighHalfH * 0.74;
    ctx.fillStyle = 'rgba(5, 8, 14, 0.22)';
    ctx.fillRect(pocketX + 0.7, -pocketH + 0.7, pocketW, pocketH * 1.80);
    ctx.fillStyle = pantsCamo ? 'rgba(0, 0, 0, 0.18)' : pantsPal.base;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(pocketX, -pocketH, pocketW, pocketH * 1.80, 0.75);
    else ctx.rect(pocketX, -pocketH, pocketW, pocketH * 1.80);
    ctx.fill();
    ctx.strokeStyle = _LEG_SEAM;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Klapa kieszeni cargo + subtelny pasek zapiecia
    ctx.fillStyle = 'rgba(10, 14, 20, 0.34)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(pocketX - 0.35, -pocketH - 1.0, pocketW + 0.7, 2.3, 0.55);
    else ctx.rect(pocketX - 0.35, -pocketH - 1.0, pocketW + 0.7, 2.3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(pocketX + 0.2, -pocketH - 0.75, pocketW - 0.4, 0.45);
    ctx.strokeStyle = _LEG_SEAM;
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }

  // Rany postrzalowe i rozdarcia bojowek na udzie
  drawThighWounds(ctx, l1, thighHalfH, legDmgRatio, isFrontLeg);

  if (isJuggernaut) {
    drawJuggernautThighArmor(ctx, l1, thighHalfH, isFrontLeg);
  }

  // Wyposazenie taktyczne na udach
  if (playerRef) {
    if (legSide === 'right') {
      drawRightThighPistolHolster(ctx, playerRef, l1, thighHalfH, facing, v, isFrontLeg);
    } else if (legSide === 'left') {
      drawLeftThighMeleeSheath(ctx, playerRef, l1, thighHalfH, facing, v, isFrontLeg);
    }
  }

  ctx.restore();

  // LYDKA, BOJOWKI I NAKOLANNIK TAKTYCZNY (zwezana lydka wpuszczona w cholewke buta)
  ctx.save();
  ctx.translate(ik.kneeX, ik.kneeY);
  ctx.rotate(shinAng);
  if (facing < 0) ctx.scale(1, -1);

  const baseCalf = isSculpted ? 4.65 : (isFemale ? 3.90 : 4.45);
  const calfBulge = baseCalf * muscle;
  const achillesHalfW = (isFemale ? 1.92 : 2.22) * muscle;

  if (activeCostumeId) {
    drawCostumeShin(ctx, l2, calfBulge, achillesHalfW, muscle, isFrontLeg, activeCostumeId);
  } else if (isShorts) {
    const kneeR = 2.75 * muscle;
    const skinBase = isZombie ? (v.skinMid || '#4a5d4e') : (isFrontLeg ? (v.skinMid || '#f5b078') : (v.skinBack || '#de935e'));

    ctx.beginPath();
    ctx.arc(0, 0, kneeR * 0.85, 0, Math.PI * 2);
    ctx.fillStyle = skinBase;
    ctx.fill();

    const traceBareCalf = () => {
      ctx.beginPath();
      ctx.moveTo(0, -kneeR * 0.85);
      ctx.quadraticCurveTo(l2 * 0.35, -kneeR * 0.86, l2 - 3.2, -achillesHalfW * 0.94);
      ctx.lineTo(l2 - 3.2, achillesHalfW * 0.96);
      ctx.quadraticCurveTo(l2 * 0.66, achillesHalfW * 1.12, l2 * 0.34, calfBulge * 1.06);
      ctx.quadraticCurveTo(l2 * 0.12, calfBulge * 0.84, 0, kneeR * 0.85);
      ctx.closePath();
    };

    traceBareCalf();
    ctx.fillStyle = skinBase;
    ctx.fill();

    // Cel-shading po tylnej (+Y) stronie lydki
    ctx.fillStyle = _LEG_CEL_SHADE;
    ctx.beginPath();
    ctx.moveTo(0, 0.25 * muscle);
    ctx.lineTo(l2 - 3.2, 0.15 * muscle);
    ctx.lineTo(l2 - 3.2, achillesHalfW * 0.96);
    ctx.quadraticCurveTo(l2 * 0.66, achillesHalfW * 1.12, l2 * 0.34, calfBulge * 1.06);
    ctx.quadraticCurveTo(l2 * 0.12, calfBulge * 0.84, 0, kneeR * 0.85);
    ctx.closePath();
    ctx.fill();

    if (!isFrontLeg) {
      traceBareCalf();
      ctx.fillStyle = _LEG_BACK_DIM;
      ctx.fill();
    }

    // Rim light po przedniej (-Y) krawedzi piszczeli
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(kneeR * 0.55, -kneeR * 0.64);
    ctx.lineTo(l2 * 0.68, -achillesHalfW * 0.80);
    ctx.stroke();

    ctx.strokeStyle = _LEG_OUTLINE;
    ctx.lineWidth = outerLegLW - 0.1;
    ctx.beginPath();
    ctx.moveTo(0, -kneeR * 0.85);
    ctx.quadraticCurveTo(l2 * 0.35, -kneeR * 0.86, l2 - 3.2, -achillesHalfW * 0.94);
    ctx.moveTo(l2 - 3.2, achillesHalfW * 0.96);
    ctx.quadraticCurveTo(l2 * 0.66, achillesHalfW * 1.12, l2 * 0.34, calfBulge * 1.06);
    ctx.quadraticCurveTo(l2 * 0.12, calfBulge * 0.84, 0, kneeR * 0.85);
    ctx.stroke();
  } else {
    const blouseEnd = l2 - 4.0;
    const kneeCapR = 3.15 * muscle;
    ctx.beginPath();
    ctx.arc(0, 0, kneeCapR, 0, Math.PI * 2);
    if (pantsCamo) {
      const pat = getCamoPattern(pantsCamo, ctx);
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fill();
      } else {
        ctx.save();
        ctx.clip();
        drawCamoSplotches(ctx, pantsCamo, -kneeCapR, -kneeCapR, kneeCapR, kneeCapR);
        ctx.restore();
      }
    } else {
      ctx.fillStyle = pantsPal.base || '#27272a';
      ctx.fill();
    }

    // Zwężana lydka spodni bojowek wpuszczona czysto w cholewke buta
    const traceShinPants = () => {
      ctx.beginPath();
      ctx.moveTo(0, -3.05 * muscle);
      ctx.quadraticCurveTo(1.8, -3.50 * muscle, 3.0, -3.35 * muscle);
      ctx.bezierCurveTo(
        l2 * 0.30, -3.15 * muscle,
        l2 * 0.64, -2.95 * muscle,
        blouseEnd - 1.4, -achillesHalfW * 1.24
      );
      ctx.quadraticCurveTo(blouseEnd + 0.5, -achillesHalfW * 0.98, blouseEnd, -achillesHalfW * 0.78);
      ctx.quadraticCurveTo(blouseEnd + 0.7, 0, blouseEnd, achillesHalfW * 0.84);
      ctx.quadraticCurveTo(blouseEnd + 0.4, achillesHalfW * 1.22, blouseEnd - 2.0, achillesHalfW * 1.28);
      ctx.bezierCurveTo(
        l2 * 0.60, calfBulge * 0.92,
        l2 * 0.28, calfBulge * 1.04,
        0, 2.90 * muscle
      );
      ctx.closePath();
    };

    traceShinPants();

    if (pantsCamo) {
      const pat = getCamoPattern(pantsCamo, ctx);
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fill();
      } else {
        ctx.save();
        ctx.clip();
        drawCamoSplotches(ctx, pantsCamo, 0, -calfBulge * 1.05, blouseEnd, calfBulge * 1.05);
        ctx.restore();
        traceShinPants();
      }
    } else {
      ctx.fillStyle = pantsPal.base || '#27272a';
      ctx.fill();
    }

    // Kierunkowy cel-shading 2D po tylnej (+Y) stronie lydki
    ctx.fillStyle = _LEG_CEL_SHADE;
    ctx.beginPath();
    ctx.moveTo(0, 0.25 * muscle);
    ctx.lineTo(blouseEnd, 0.15 * muscle);
    ctx.quadraticCurveTo(blouseEnd + 0.4, achillesHalfW * 1.22, blouseEnd - 2.0, achillesHalfW * 1.28);
    ctx.bezierCurveTo(l2 * 0.60, calfBulge * 0.92, l2 * 0.28, calfBulge * 1.04, 0, 2.90 * muscle);
    ctx.closePath();
    ctx.fill();

    // Przyciemnienie glebi dla dalszej (tylnej) nogi
    if (!isFrontLeg) {
      traceShinPants();
      ctx.fillStyle = _LEG_BACK_DIM;
      ctx.fill();
    }

    // Rim light po przedniej (-Y) krawedzi lydki
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(3.2, -2.75 * muscle);
    ctx.quadraticCurveTo(l2 * 0.48, -2.55 * muscle, blouseEnd - 2.0, -achillesHalfW * 0.95);
    ctx.stroke();

    // Zewnetrzny kontur lydki (grafit 1.75 px)
    ctx.strokeStyle = _LEG_OUTLINE;
    ctx.lineWidth = outerLegLW;
    ctx.beginPath();
    ctx.moveTo(0, -3.05 * muscle);
    ctx.quadraticCurveTo(1.8, -3.50 * muscle, 3.0, -3.35 * muscle);
    ctx.bezierCurveTo(
      l2 * 0.30, -3.15 * muscle,
      l2 * 0.64, -2.95 * muscle,
      blouseEnd - 1.4, -achillesHalfW * 1.24
    );
    ctx.quadraticCurveTo(blouseEnd + 0.5, -achillesHalfW * 0.98, blouseEnd, -achillesHalfW * 0.78);
    ctx.moveTo(blouseEnd, achillesHalfW * 0.84);
    ctx.quadraticCurveTo(blouseEnd + 0.4, achillesHalfW * 1.22, blouseEnd - 2.0, achillesHalfW * 1.28);
    ctx.bezierCurveTo(
      l2 * 0.60, calfBulge * 0.92,
      l2 * 0.28, calfBulge * 1.04,
      0, 2.90 * muscle
    );
    ctx.stroke();

    // Cienkie faldy wpuszczenia spodni w cholewke buta
    ctx.strokeStyle = _LEG_SEAM;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(blouseEnd - 3.4, -achillesHalfW * 0.85);
    ctx.quadraticCurveTo(blouseEnd - 1.3, 0.2, blouseEnd - 2.8, achillesHalfW * 0.96);
    ctx.moveTo(blouseEnd - 1.6, -achillesHalfW * 0.75);
    ctx.quadraticCurveTo(blouseEnd - 0.3, 0.0, blouseEnd - 1.3, achillesHalfW * 0.82);
    ctx.stroke();
  }

  // Wyprofilowany nakolannik taktyczny na kolanie (naturalnie maskuje staw IK w kazdej pozie)
  if (!activeCostumeId && !isZombie && !isJuggernaut) {
    drawTacticalKneePad(ctx, muscle, isFrontLeg);
  }

  // Rany na lydce / uszkodzenia tkaniny
  drawShinWounds(ctx, l2, calfBulge, legDmgRatio, isFrontLeg);

  if (isJuggernaut) {
    drawJuggernautShinArmor(ctx, l2, calfBulge, achillesHalfW, isFrontLeg);
  }

  // Cholewka buta rysowana NA wierzchu nogawki (wyzsze buty zakrywaja dol spodni)
  drawBootCollarOverPants(ctx, shoesStyle, shoesColor, isFrontLeg, muscle, l2, achillesHalfW, v, facing);

  ctx.restore();

  // WOJSKOWY BUT TAKTYCZNY (MILITARY COMBAT BOOT)
  const shinDx = (ik.footX - ik.kneeX) * facing;
  const shinDy = ik.footY - ik.kneeY;
  const localShinAng = Math.atan2(shinDy, shinDx);

  const pose = playerRef ? playerRef.pose : {};
  // Kluczowanie wg strony nogi ('right' = footFront, 'left' = footBack), niezaleznie od zwrotu postaci,
  // aby obrot w lewo/prawo nie podmienial katow miedzy nogami
  const isRightLeg = (legSide !== 'left');
  const flexProp = isRightLeg ? 'flexFront' : 'flexBack';
  const effProp = isRightLeg ? 'effAnkleFront' : 'effAnkleBack';
  const toeHintProp = isRightLeg ? 'footFrontToeBend' : 'footBackToeBend';
  const swingHintProp = isRightLeg ? 'footFrontSwingFactor' : 'footBackSwingFactor';
  const toeBendHint = (pose && typeof pose[toeHintProp] === 'number' && Number.isFinite(pose[toeHintProp]))
    ? pose[toeHintProp]
    : null;
  const swingFactorHint = (pose && typeof pose[swingHintProp] === 'number' && Number.isFinite(pose[swingHintProp]))
    ? pose[swingHintProp]
    : null;

  const isSpecialKick = playerRef && (playerRef.kickState === 'SWING' || playerRef.isCharging);
  const bootPose = solveBootAnkleAndFlex(localShinAng, ankleRot, facing, playerRef, targetFootY, toeBendHint, swingFactorHint);
  const targetEffAnkle = bootPose.targetEffAnkle;
  const targetFlex = bootPose.targetFlex;

  if (pose[flexProp] === undefined) pose[flexProp] = targetFlex;
  if (pose[effProp] === undefined) pose[effProp] = targetEffAnkle;

  let flexSmooth = 0.24;
  let ankleSmooth = 0.28;
  if (playerRef && playerRef.isDead) {
    flexSmooth = 0.85;
    ankleSmooth = 0.85;
  } else if (isSpecialKick) {
    flexSmooth = 0.45;
    ankleSmooth = 0.55;
  } else if (playerRef && playerRef.isRolling) {
    flexSmooth = 0.72;
    ankleSmooth = 0.65;
  } else if (playerRef && !playerRef.isRolling && (playerRef.isCrouching || playerRef.gaitMode === 'CROUCH' || playerRef.gaitMode === 'CROUCH_WALK')) {
    const isReleasingFlex = targetFlex < (pose[flexProp] || 0);
    flexSmooth = isReleasingFlex ? 0.82 : 0.76;
    ankleSmooth = 0.72;
  } else if (isGroundedStandingIdleLeg(playerRef)) {
    flexSmooth = 0.68;
    ankleSmooth = 0.68;
  }

  pose[flexProp] += (targetFlex - pose[flexProp]) * flexSmooth;
  pose[effProp] = lerpAngle(pose[effProp], targetEffAnkle, ankleSmooth);

  const effAnkle = pose[effProp];
  const flexAngle = Math.max(0, pose[flexProp]);

  ctx.save();
  ctx.translate(ik.footX, ik.footY);
  ctx.rotate(effAnkle);
  ctx.scale(facing, 1);

  drawFootwear(ctx, shoesStyle, shoesColor, isFrontLeg, muscle, isSculpted, v, flexAngle);

  ctx.restore();

  return ik;
}

/**
 * Rysuje wylacznie przednia noge (uzywane m.in. w kolejnosc warstw nad bronia/kabura)
 */
export function drawFrontLegOnly(ctx, GROUND_Y, p) {
  if (!p || p.dismembered?.legFront) return;

  const hipX = (p.x + p.w / 2) + p.lastHipShiftX;
  const hipY = p.y + p.h - 40 + (p.pelvisY !== undefined ? p.pelvisY : -11.8);

  const v = p._cachedVisuals || p.currentClass?.visuals || DEFAULT_VISUALS;
  v.jetFuel = p.jetFuel;
  v.jetMax = p.jetMax;
  v.hasRocketBoots = !p.isZombie && (hasRocketBootsEquipped(p) || p.customVisuals?.hasRocketBoots === true);

  renderIKLeg(
    ctx,
    hipX + (2 * p.facing),
    hipY,
    p.lastFootFrontX,
    p.lastFootFrontY,
    p.thighLen,
    p.shinLen,
    p.lastFootFrontAnkle,
    p.facing,
    v.jerseyStripe,
    v.jerseyStripe,
    v.bootColor,
    true,
    v,
    p,
    'right'
  );
}
