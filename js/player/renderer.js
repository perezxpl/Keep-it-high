// =========================================================================
// PLAYER/RENDERER.JS - GLOWNY KOORDYNATOR I FASADA RENDEROWANIA POSTACI 2.5D
// Podmoduly w js/player/renderer/: poseTargets.js, poseSolver.js, head.js, body.js, overlays.js
// =========================================================================

import { rightStick } from '../mobileControls.js';
import { camera } from '../camera.js';
import { isFlareThrowType, getFlareTypeFromThrowType } from '../killstreaks/tacticalFlare.js';
import { normalizeGender, hasJetpackEquipped, hasRocketBootsEquipped } from '../classes/index.js';
import { DEFAULT_VISUALS, localPlayerCustomVisuals } from './hair.js';
import {
  isPlayerCulledByCamera,
  drawDissolvedOrGibbedLabel,
  drawStatusOverlays
} from './renderer/overlays.js';
import { resolveBasePoseTargets } from './renderer/poseTargets.js';
import { smoothAndFinalizePose } from './renderer/poseSolver.js';
import {
  drawBackgroundLimbs,
  drawTorsoAndGear,
  drawForegroundLimbsAndWeapon
} from './renderer/body.js';
import {
  resolveEntityCosmetics,
  emitPhoenixTrailIfNeeded,
  stepAndDrawCosmeticParticles
} from './renderer/legendaryCosmetics.js';
import { MOVEMENT_FEEL_CONFIG } from './movementFeel.js';
import { drawHitFlashSilhouette } from './feedback.js';
import { getRollPoseTransform } from './roll.js';
import { getTurboBodyRotation } from './turboFlight.js';
import { getPlayerColliderHeight } from './postureClearance.js';
import {
  drawCachedOrbitalPlayer,
  beginOrbitalSpriteFrame,
  resetOrbitalSpriteCache,
  getOrbitalSpriteCacheStats
} from './renderer/orbitalSpriteCache.js';

export {
  DEFAULT_VISUALS,
  HAIR_STYLE_LIST,
  HAIR_COLOR_LIST,
  setLocalPlayerCustomVisuals,
  getLocalPlayerCustomVisuals,
  getHairPalette,
  drawCharacterHairProfile,
  drawCharacterHairOverEarProfile,
  drawCharacterHairFrontOrBack,
  drawHeadHairPreview
} from './hair.js';

export {
  BEARD_STYLE_LIST,
  BEARD_COLOR_LIST,
  getBeardPalette,
  drawCharacterFacialHairProfile,
  drawHeadBeardPreview
} from './facialHair.js';

export {
  HEADGEAR_STYLE_LIST,
  HEADGEAR_COLOR_LIST,
  getHeadgearPalette,
  drawCharacterHeadgearProfile,
  drawHeadHeadgearPreview
} from './headgear.js';

export {
  MASK_STYLE_LIST,
  MASK_COLOR_LIST,
  doesMaskSupportColor,
  getMaskPalette,
  drawCharacterMaskProfile,
  drawHeadMaskPreview
} from './mask.js';

export {
  NECK_STYLE_LIST,
  doesNeckSupportColor,
  drawCharacterNeckProfile,
  drawHeadNeckPreview
} from './neck.js';

export {
  TORSO_STYLE_LIST,
  TORSO_COLOR_LIST,
  isLongSleeve,
  getCamoType,
  doesTorsoSupportColor,
  getTorsoPalette,
  drawCamoSplotches,
  drawTorsoShirt,
  drawTorsoPreview
} from './torso.js';

export {
  PANTS_STYLE_LIST,
  PANTS_COLOR_LIST,
  isPantsShorts,
  getPantsCamoType,
  doesPantsSupportColor,
  getPantsPalette,
  drawPantsPreview
} from './pants.js';

export {
  SHOES_STYLE_LIST,
  SHOES_STYLE_NAMES,
  SHOES_COLOR_LIST,
  getShoesPalette,
  isHighBoot,
  drawBootCollarOverPants,
  drawFootwear,
  drawShoesPreview
} from './shoes.js';

export {
  JETPACK_STYLE_LIST,
  JETPACK_STYLE_NAMES,
  JETPACK_COLOR_LIST,
  JETPACK_COLOR_NAMES,
  getJetpackFlamePalette,
  drawJetpackThrustPlume,
  drawJetpackPreview,
  drawPersonalGearPreview
} from './jetpack.js';

export {
  drawLimbStump,
  drawHandheldGrenade,
  drawPlateCarrierOverlay,
  drawTacticalHand,
  renderArm,
  renderIKLeg,
  drawFrontLegOnly,
  getJetpackNozzlePos,
  drawJetpack
} from './limbs.js';

export { drawWeaponSilhouette, drawWeaponSlot, drawEntityHealthBar } from '../ui/hudCanvas.js';
export { drawGrenadeTrajectory } from './renderer/overlays.js';
export { drawPlayerNameplate, drawVectorRankInsignia, resolveNameplateAnchor, resolveNameplatePalette } from './renderer/nameplate.js';
export { beginOrbitalSpriteFrame, resetOrbitalSpriteCache, getOrbitalSpriteCacheStats };

export const ORBITAL_PLAYER_LOD_ZOOM = 0.28;

function resolveOrbitalPlayerAnchorY(GROUND_Y, p) {
  const colH = (p.isZombie && !p.isDead) ? (p.isCrawling ? (p.h || 26) : 70) : getPlayerColliderHeight(p);
  const isGrounded = (p.onGround !== undefined)
    ? (p.onGround && !p.isJumping)
    : (!p.isJumping && (p.y >= (GROUND_Y - colH - 2) || (typeof p.currentGroundY === 'number' && Math.abs(p.y + colH - p.currentGroundY) < 6)));
  return p.isZombie
    ? (p.onGround
        ? (p.groundY || ((typeof GROUND_Y === 'number' && GROUND_Y < 1500) ? GROUND_Y : (p.y + (p.isCrawling ? (p.h || 26) : 70))))
        : (p.y + (p.isCrawling ? (p.h || 26) : 70)))
    : ((isGrounded && typeof p.currentGroundY === 'number') ? p.currentGroundY : (p.y + colH));
}

function _bakeOrbitalPlayerSprite(bakeCtx, groundY, p) {
  drawPlayerFull(bakeCtx, groundY, p, true);
}

/**
 * Lekki LOD postaci dla dalekiego zoomu panoramicznego (zoom < 0.28).
 * Wykorzystuje offscreen sprite-cache prawdziwego drawPlayer() (1x drawImage,
 * max 1 wypiek/klatke) z proporcjonalnym fallbackiem humanoidalnym.
 * Na glownym ctx: ZERO shadowBlur, ZERO ctx.clip(), ZERO gradientow, ZERO tekstow.
 */
function drawPlayerOrbitalLOD(ctx, GROUND_Y, p) {
  if (!ctx || !p || p.isDead || p.isGibbed) return;
  if (p.acidDeath && p.acidDeath.active) return;

  const w = p.w || 24;
  const centerX = p.x + w * 0.5;
  const floorY = resolveOrbitalPlayerAnchorY(GROUND_Y, p);
  drawCachedOrbitalPlayer(ctx, GROUND_Y, p, centerX, floorY, _bakeOrbitalPlayerSprite);
}

/**
 * Orkiestruje pelny potok renderowania postaci 2.5D (gracz, bot, zombie, podglad kreatora/menu)
 */
export function drawPlayer(ctx, GROUND_Y, p) {
  if (!p) return;

  if (isPlayerCulledByCamera(p)) return;
  if (drawDissolvedOrGibbedLabel(ctx, p)) return;

  const camZoom = (camera && typeof camera.zoom === 'number' && Number.isFinite(camera.zoom) && camera.zoom > 0)
    ? camera.zoom
    : 1.0;
  if (!p._isCreatorPreview && !p._isLobbyPreview && camZoom < ORBITAL_PLAYER_LOD_ZOOM) {
    drawPlayerOrbitalLOD(ctx, GROUND_Y, p);
    return;
  }

  drawPlayerFull(ctx, GROUND_Y, p, false);
}

function drawPlayerFull(ctx, GROUND_Y, p, isSpriteBake) {
  ctx.save();

  const isDissolving = !isSpriteBake && !!(p.acidDeath && p.acidDeath.active);
  const maxDuration = (p.acidDeath && (p.acidDeath.maxDuration || p.acidDeath.duration)) || 1.2;
  const dissolveProgress = isDissolving ? Math.min(1.0, Math.max(0, (p.acidDeath.timer || 0) / maxDuration)) : 0;
  if (isDissolving && dissolveProgress >= 1.0) {
    ctx.restore();
    return;
  }

  if (isDissolving) {
    const anchorY = p.acidDeath.hazardY || (p.y + (p.h || 70));
    const anchorX = p.x + (p.w || 24) / 2;

    ctx.translate(anchorX, anchorY);
    ctx.scale(1 - dissolveProgress * 0.25, Math.max(0.05, 1 - dissolveProgress));
    ctx.translate(-anchorX, -anchorY);

    ctx.globalAlpha = Math.max(0, 1 - dissolveProgress);
  } else if (!isSpriteBake && p.spawnProtectionTimer > 0 && !p.isDead) {
    const pulse = 0.55 + 0.35 * Math.sin(performance.now() * 0.016);
    ctx.globalAlpha = pulse;
  } else if (p.isZombie && p.isDead && (p.decapitated || !p.hasHead) && (p.decayTimer || 0) > 9.0) {
    const fade = Math.max(0, 1.0 - ((p.decayTimer - 9.0) / 5.0));
    ctx.globalAlpha = fade;
  }

  if (!isSpriteBake && !p.isDead && !isDissolving && !p._isCreatorPreview && !p._isLobbyPreview && Math.abs(p.visualYOffset || 0) > MOVEMENT_FEEL_CONFIG.VISUAL_Y_OFFSET_EPS) {
    ctx.translate(0, p.visualYOffset);
  }

  const isLocalOrCreator = !p.isZombie && !!(p._isCreatorPreview || (typeof window !== 'undefined' && p === window.player));
  const localVisualsChanged = isLocalOrCreator && (p._lastLocalVisuals !== localPlayerCustomVisuals);

  if (p.isZombie) {
    if (p.isCrawling) {
      p.w = 34;
      p.h = 26;
      p.pelvisY = 0;
      p.gaitMode = 'CRAWL';
    } else {
      p.w = 24;
      p.h = 70;
      if (!p.isDead && (!p.riseTimer || p.riseTimer <= 0)) {
        p.pelvisY = -11.8;
        if (p.gaitMode === 'CROUCH' || p.gaitMode === 'CROUCH_WALK' || p.gaitMode === 'PRONE' || p.gaitMode === 'CRAWL') {
          p.gaitMode = Math.abs(p.vx || 0) > 0.1 ? 'WALK' : 'IDLE';
        }
      }
    }
    p.thighLen = 25;
    p.shinLen = 24;
    p.upperArmLen = 14;
    p.forearmLen = 13;
    p.isCrouching = false;
    p.crouching = false;
    p.crouchTimer = 0;
    p.crouchBlend = 0;
    p.crouchFactor = 0;
    p.crouchToggled = false;
    p.crouchHoldTimer = 0;
    p.rollTimer = 0;
    p.isProne = false;
    p.staggerTimer = 0;
    if (p.keys) p.keys.down = false;
  }

  const resolvedGender = p.isZombie ? 'male' : normalizeGender(p.gender || p.customVisuals?.gender || (isLocalOrCreator ? localPlayerCustomVisuals?.gender : 'male'));
  if (!p._cachedVisuals || p._visualsDirty || localVisualsChanged || p._cachedVisuals.gender !== resolvedGender) {
    const mergedRaw = {
      ...DEFAULT_VISUALS,
      ...(p.currentClass?.visuals || {}),
      ...(isLocalOrCreator ? localPlayerCustomVisuals : {}),
      ...(p.customVisuals || {}),
      gender: resolvedGender
    };
    const explicitHair = p.customVisuals?.hairStyle || (isLocalOrCreator ? localPlayerCustomVisuals?.hairStyle : null);
    if (resolvedGender === 'female') {
      if (!explicitHair) {
        mergedRaw.hairStyle = 'ponytail';
      }
      mergedRaw.beardStyle = 'clean';
    }
    p._cachedVisuals = mergedRaw;
    p._visualsDirty = false;
    if (isLocalOrCreator) {
      p._lastLocalVisuals = localPlayerCustomVisuals;
    }
  }
  const v = p._cachedVisuals;
  v.gender = resolvedGender;
  const isFemale = (resolvedGender === 'female' && !p.isZombie);
  v.isFemale = isFemale;
  v.jetFuel = p.jetFuel;
  v.jetMax = p.jetMax;
  v.isJetpacking = !!p.isJetpacking;
  const rocketBootsOn = !p.isZombie && (hasRocketBootsEquipped(p) || p.customVisuals?.hasRocketBoots === true);
  const legCos = resolveEntityCosmetics(p, v);
  v.jetpackSkin = legCos.jetpackSkin;
  v.bootsSkin = legCos.bootsSkin;
  v.trailEffect = legCos.trailEffect;
  v.headSkin = legCos.headSkin;
  v.costumeSkin = legCos.costumeSkin;
  v.hasRocketBoots = rocketBootsOn;
  v.hasJetpack = !p.isZombie && hasJetpackEquipped(p);
  v.bootsDashing = rocketBootsOn && !!(p.rocketBoots && p.rocketBoots.dashing);
  v.bootsCharging = rocketBootsOn && !!(p.rocketBoots && (p.rocketBoots.isKeyCharging || p.rocketBoots.isTouchCharging));
  const throwSlotIdx = p.loadout?.pocket2?.activeThrowableIndex || 0;
  const selectedThrowableId = p.loadout?.pocket2?.throwables?.[throwSlotIdx] || 'GRENADE';
  const activeFlareThrow = (p.throwAnim && p.throwAnim.active && !p.throwAnim.spawned && isFlareThrowType(p.throwAnim.throwType))
    ? getFlareTypeFromThrowType(p.throwAnim.throwType)
    : null;
  const idleFlareType = (!p.isDead && (p.holdingFlareType === 'MORTAR_STRIKE' || p.holdingFlareType === 'GUNSHIP_SUPPORT') && !(p.staggerTimer > 0) && !p.isReloading && !p.meleeState && !p.isZombie)
    ? p.holdingFlareType
    : null;
  const isArmedThrowableIdle = Boolean(
    idleFlareType ||
    (isLocalOrCreator && !p.orbitalControlActive && rightStick && rightStick.armedMode === 'GRENADE' && (p.grenades ?? 1) > 0 && !p.isDead && !(p.staggerTimer > 0) && !p.isReloading && !p.meleeState && !p.isZombie)
  );
  v.heldFlareType = activeFlareThrow || idleFlareType || null;
  v.heldGrenade = !v.heldFlareType && !!((p.throwAnim && p.throwAnim.active && !p.throwAnim.spawned && p.throwAnim.throwType !== 'TOMAHAWK') || isArmedThrowableIdle);
  v.heldTomahawk = !!(p.throwAnim && p.throwAnim.active && !p.throwAnim.spawned && p.throwAnim.throwType === 'TOMAHAWK');
  v.throwType = (p.throwAnim && p.throwAnim.active) ? (p.throwAnim.throwType || selectedThrowableId) : selectedThrowableId;
  const _cookMaxFuse = (p.throwAnim && p.throwAnim.maxFuse > 0 && p.throwAnim.maxFuse < 10000) ? p.throwAnim.maxFuse : 150;
  v.grenadeCookRatio = (p.throwAnim && p.throwAnim.active && p.throwAnim.cookTimer) ? Math.min(1.0, p.throwAnim.cookTimer / _cookMaxFuse) : 0;
  const baseMuscle = v.muscleMult || 1.0;
  const genderMuscle = isFemale ? (baseMuscle * 0.91) : baseMuscle;
  const muscle = (p.isJuggernaut && !p.isZombie) ? Math.max(genderMuscle * 1.28, 1.38) : genderMuscle;
  const isSculpted = !!v.sculptedMuscles;

  if (!p.thighLen) p.thighLen = p.body?.thighLen || 25;
  if (!p.shinLen) p.shinLen = p.body?.shinLen || 24;
  if (!p.upperArmLen) p.upperArmLen = p.body?.upperArmLen || 14;
  if (!p.forearmLen) p.forearmLen = p.body?.forearmLen || 13;
  if (!p.pose) p.pose = { initialized: false };

  const colH = (p.isZombie && !p.isDead) ? (p.isCrawling ? (p.h || 26) : 70) : getPlayerColliderHeight(p);
  const centerX = p.x + p.w / 2;
  const isGrounded = (p.onGround !== undefined)
    ? (p.onGround && !p.isJumping)
    : (!p.isJumping && (p.y >= (GROUND_Y - colH - 2) || (typeof p.currentGroundY === 'number' && Math.abs(p.y + colH - p.currentGroundY) < 6)));
  const standingY = p.isZombie
    ? (p.onGround
        ? (p.groundY || ((typeof GROUND_Y === 'number' && GROUND_Y < 1500) ? GROUND_Y : (p.y + (p.isCrawling ? (p.h || 26) : 70))))
        : (p.y + (p.isCrawling ? (p.h || 26) : 70)))
    : ((isGrounded && typeof p.currentGroundY === 'number') ? p.currentGroundY : (p.y + colH));
  const floorY = standingY;
  const juggSX = (p.isJuggernaut && !p.isZombie && !isDissolving) ? 1.13 : 1.0;
  const juggSY = (p.isJuggernaut && !p.isZombie && !isDissolving) ? 1.09 : 1.0;
  const sqSX = (!p.isDead && !isDissolving && !p._isCreatorPreview && !p._isLobbyPreview && Number.isFinite(p.scaleX)) ? p.scaleX : 1.0;
  const sqSY = (!p.isDead && !isDissolving && !p._isCreatorPreview && !p._isLobbyPreview && Number.isFinite(p.scaleY)) ? p.scaleY : 1.0;
  const totalSX = juggSX * sqSX;
  const totalSY = juggSY * sqSY;
  if (totalSX !== 1.0 || totalSY !== 1.0) {
    ctx.translate(centerX, floorY);
    ctx.scale(totalSX, totalSY);
    ctx.translate(-centerX, -floorY);
  }
  const plantFloorY = floorY - 3.5;
  const isRollingVisual = Boolean(!p.isZombie && !p.isDead && p.isRolling);
  const rollPose = isRollingVisual ? getRollPoseTransform(p) : null;
  const rollDir = rollPose ? rollPose.dir : ((p.facing < 0) ? -1 : 1);
  const hipX = isRollingVisual && rollPose ? (centerX + rollPose.hipBackOffsetX) : centerX;
  const rollStandH = (!p.isZombie && p.isRolling && p.rollPrevHeight > 0) ? p.rollPrevHeight : colH;
  let hipY = (p.isZombie && !p.isDead && (!p.riseTimer || p.riseTimer <= 0))
    ? (p.onGround
        ? (p.isCrawling ? (plantFloorY - 3.5) : (plantFloorY - 48.3))
        : (p.y + colH - 40 + (p.pelvisY !== undefined ? p.pelvisY : -11.8)))
    : (isRollingVisual && rollPose
        ? (floorY - 51.8 + rollPose.hipDropY)
        : (p.y + rollStandH - 40 + (p.pelvisY !== undefined ? p.pelvisY : -11.8)));
  if (p.isProne) {
    hipY = plantFloorY - 2.5;
  } else if (p.staggerTimer > 0) {
    const isStaggerLanded = (p.staggerLanded || p.onGround);
    if (isStaggerLanded) {
      hipY = floorY - 6;
    } else {
      hipY = p.y + 10;
    }
  }
  const speed = Math.abs(isSpriteBake ? (p.vx || 0) : p.vx);

  const yaw = isRollingVisual
    ? (rollDir < 0 ? Math.PI : 0)
    : ((p.yaw !== undefined) ? p.yaw : (p.facing < 0 ? Math.PI : 0));
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);

  const currentFacingDir = isRollingVisual ? rollDir : (cosYaw >= 0 ? 1 : -1);
  const isRightLimbForeground = currentFacingDir >= 0;
  const isLookingAway = sinYaw < -0.45;
  const isNearProfile = Math.abs(cosYaw) >= 0.28;

  const targets = resolveBasePoseTargets(
    p, centerX, hipX, hipY, floorY, plantFloorY, standingY, speed, isGrounded,
    currentFacingDir, isRightLimbForeground, cosYaw, sinYaw, isArmedThrowableIdle
  );

  const joints = smoothAndFinalizePose(
    p, targets, centerX, plantFloorY, speed, isGrounded,
    cosYaw, sinYaw, currentFacingDir, isRightLimbForeground
  );

  const pose = p.pose;
  const finalHipX = targets.hipX;
  const finalHipY = targets.hipY;
  const hipOffsetHoriz = (cosYaw * 0.35) - (sinYaw * 3.2);
  const hipRightX = finalHipX + hipOffsetHoriz;
  const hipLeftX = finalHipX - hipOffsetHoriz;

  const armColBack = v.armColorBack || '#991b1b';

  v.pistonCompression = (isGrounded && p.isJumpCharging) ? (p.jumpChargePower || (p.blastBelt ? p.blastBelt.chargeRatio : 0)) : 0;
  p.currentClass?.onDrawUnder?.(ctx, p);

  const armFrontDis = !p.isZombie && !!p.dismembered?.armFront;
  const armBackDis = !p.isZombie && !!p.dismembered?.armBack;
  const legFrontDis = (!p.isZombie || p.isCrawling) && !!p.dismembered?.legFront;
  const legBackDis = (!p.isZombie || p.isCrawling) && !!p.dismembered?.legBack;

  const maxHp = p.maxHp || 100;
  const curHp = Math.max(0, p.hp ?? 100);
  const dmgRatio = p.isDead ? 1.0 : (p.isZombie ? Math.max(0.75, 1.0 - (curHp / maxHp)) : Math.max(0, Math.min(1.0, 1.0 - (curHp / maxHp))));

  const turboBodyAngle = (!isRollingVisual && !p.isZombie && !p.isDead && !p.isProne)
    ? getTurboBodyRotation(p)
    : 0;
  const isTurboRotated = Math.abs(turboBodyAngle) > 0.002;
  const crawlSlopeAngle = (!isRollingVisual && !p.isZombie && !p.isDead && p.isProne && Number.isFinite(p.crawlSlopeAngle))
    ? p.crawlSlopeAngle
    : 0;
  const isCrawlSlopeRotated = Math.abs(crawlSlopeAngle) > 0.002;

  if (isRollingVisual && rollPose) {
    const rollPivotY = floorY - rollPose.pivotOffsetY;
    ctx.save();
    ctx.translate(centerX, rollPivotY);
    ctx.rotate(rollPose.angle);
    ctx.translate(-centerX, -rollPivotY);
  } else if (isTurboRotated) {
    const turboPivotY = finalHipY - 8;
    ctx.save();
    ctx.translate(finalHipX, turboPivotY);
    ctx.rotate(turboBodyAngle);
    ctx.translate(-finalHipX, -turboPivotY);
  } else if (isCrawlSlopeRotated) {
    // Obrot calego modelu czolgajacej sie postaci wokol punktu styku z podlozem (przed jakimkolwiek scale(facing, 1))
    ctx.save();
    ctx.translate(centerX, floorY);
    ctx.rotate(crawlSlopeAngle);
    ctx.translate(-centerX, -floorY);
  }

  drawBackgroundLimbs(
    ctx, p, v, finalHipX, finalHipY, hipRightX, hipLeftX, plantFloorY,
    joints, pose, currentFacingDir, isRightLimbForeground, armColBack,
    armFrontDis, armBackDis, legFrontDis, legBackDis
  );

  const absCos = Math.abs(cosYaw);
  const absSin = Math.sin(sinYaw);
  drawTorsoAndGear(
    ctx, p, v, finalHipX, finalHipY, pose, absCos, absSin, cosYaw,
    currentFacingDir, isLookingAway, isNearProfile, muscle, isSculpted, dmgRatio
  );

  drawForegroundLimbsAndWeapon(
    ctx, p, v, finalHipY, hipRightX, hipLeftX, joints, pose,
    currentFacingDir, isRightLimbForeground, isArmedThrowableIdle, targets.weaponHold, armColBack,
    armFrontDis, armBackDis, legFrontDis, legBackDis
  );

  if (!isSpriteBake && !p.isDead && !isDissolving && !p._isCreatorPreview && !p._isLobbyPreview && (p.hitFlash || 0) > 0.01) {
    drawHitFlashSilhouette(ctx, p, centerX, floorY, (sCtx) => {
      drawBackgroundLimbs(
        sCtx, p, v, finalHipX, finalHipY, hipRightX, hipLeftX, plantFloorY,
        joints, pose, currentFacingDir, isRightLimbForeground, armColBack,
        armFrontDis, armBackDis, legFrontDis, legBackDis
      );
      drawTorsoAndGear(
        sCtx, p, v, finalHipX, finalHipY, pose, absCos, absSin, cosYaw,
        currentFacingDir, isLookingAway, isNearProfile, muscle, isSculpted, dmgRatio
      );
      drawForegroundLimbsAndWeapon(
        sCtx, p, v, finalHipY, hipRightX, hipLeftX, joints, pose,
        currentFacingDir, isRightLimbForeground, isArmedThrowableIdle, targets.weaponHold, armColBack,
        armFrontDis, armBackDis, legFrontDis, legBackDis
      );
    });
  }

  if ((isRollingVisual && rollPose) || isTurboRotated || isCrawlSlopeRotated) {
    ctx.restore();
  }

  if (!isSpriteBake) {
    drawStatusOverlays(ctx, GROUND_Y, p, isDissolving, dissolveProgress);
    emitPhoenixTrailIfNeeded(p, v, isGrounded);
  }
  ctx.restore();
  if (!isSpriteBake && !p._isCreatorPreview && !p._isLobbyPreview) {
    stepAndDrawCosmeticParticles(ctx);
  }
}
