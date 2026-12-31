// =========================================================================
// PLAYER/LIMBS/EQUIPMENT.JS - PRZEDMIOTY W DLONI, PLATE CARRIER I JETPACK
// =========================================================================

import { getJetpackFlamePalette, drawJetpackThrustPlume } from '../jetpack.js';
import { hasJetpackEquipped } from '../../classes/index.js';

const _JETPACK_TANK_X = [-5.5, 0.3];
const _JETPACK_SEG_Y = [10.5, 7.5, 4.5, 1.5];
const _JETPACK_RADII = [3, 3, 2, 2];

const GRENADE_SPRITE_PATH = './assets/weapons/grenade.webp?v=v257_m67_grenade_gameplay_sprite';
let _handheldGrenadeSprite = null;

function getHandheldGrenadeSprite() {
  if (_handheldGrenadeSprite) return _handheldGrenadeSprite;
  if (typeof Image === 'undefined') return null;
  _handheldGrenadeSprite = new Image();
  _handheldGrenadeSprite.src = GRENADE_SPRITE_PATH;
  return _handheldGrenadeSprite;
}

if (typeof window !== 'undefined') {
  getHandheldGrenadeSprite();
}

const AXE_SPRITE_PATH = './assets/weapons/axe.webp?v=v256_modular_melee_weapons';
let _handheldAxeSprite = null;

function getHandheldAxeSprite() {
  if (_handheldAxeSprite) return _handheldAxeSprite;
  if (typeof Image === 'undefined') return null;
  _handheldAxeSprite = new Image();
  _handheldAxeSprite.src = AXE_SPRITE_PATH;
  return _handheldAxeSprite;
}

if (typeof window !== 'undefined') {
  getHandheldAxeSprite();
}

/**
 * Rysuje toporek taktyczny trzymany w dloni przed rzutem
 */
export function drawHandheldTomahawk(ctx, x, y, scale = 1.0, facing = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale * (facing < 0 ? -1 : 1));
  ctx.rotate(-1.35);

  const img = getHandheldAxeSprite();
  if (img && img.complete && img.naturalWidth > 0) {
    const s = 19.5 / 1115;
    const pivotSpriteX = 330.0;
    const pivotSpriteY = 206.0;
    ctx.scale(s, s);
    ctx.translate(-pivotSpriteX, -pivotSpriteY);
    ctx.drawImage(img, 0, 0);
  } else {
    ctx.fillStyle = '#27272a';
    ctx.fillRect(-5.0, -1.5, 16.0, 2.4);
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(10.0, -6.5);
    ctx.lineTo(14.5, -5.0);
    ctx.lineTo(13.0, 6.0);
    ctx.lineTo(8.5, 4.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Rysuje uzbrojony granat w dloni rzucajacej (z pulsujaca dioda zapalnika i lyzka)
 */
export function drawHandheldGrenade(ctx, x, y, scale = 1.0, cookRatio = 0, facing = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale * (facing < 0 ? -1 : 1));
  ctx.rotate(0.25);

  const img = getHandheldGrenadeSprite();
  if (img && img.complete && img.naturalWidth > 0) {
    // Skalowanie granatu M67 dokladnie w dloni postaci (centrowany w zacisnietej piesci)
    const s = 0.013;
    ctx.save();
    ctx.scale(s, s);
    ctx.drawImage(img, -335, -490);
    ctx.restore();

    // Pulsujaca dioda LED uzbrojonego zapalnika (Pulsing Armed LED)
    const blinkSpeed = 0.015 + cookRatio * 0.045;
    const pulse = 0.6 + 0.4 * Math.sin(performance.now() * blinkSpeed);
    ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
    ctx.beginPath();
    ctx.arc(0.4, -5.8, 1.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0.4, -5.8, 0.45, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Korpus granatu - fasetowany, ciemno-stalowy aero-kanister (fallback, ZERO gradientow)
    ctx.fillStyle = '#262f3b';
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.6, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(5, 8, 14, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-1.1, 0.4, 2.2, 4.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0c1117';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.6, 4.8, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(-3.0, -1.6); ctx.lineTo(3.0, -1.6);
    ctx.moveTo(-3.4, 0);    ctx.lineTo(3.4, 0);
    ctx.moveTo(-3.0, 1.6);  ctx.lineTo(3.0, 1.6);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.fillRect(-1.4, -5.8, 2.8, 1.8);

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(1.0, -5.6);
    ctx.quadraticCurveTo(3.2, -4.2, 2.6, -1.0);
    ctx.stroke();

    const blinkSpeed = 0.015 + cookRatio * 0.045;
    const pulse = 0.6 + 0.4 * Math.sin(performance.now() * blinkSpeed);
    ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
    ctx.beginPath();
    ctx.arc(0, -1.0, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -1.0, 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Rysuje nakladana kamizelke kuloodporna / Plate Carrier PMC (warstwa modularna)
 */
export function drawPlateCarrierOverlay(ctx, p, v, absCos, absSin, cosYaw, isLookingAway, shoulderHalfW, waistHalfW, waistY) {
  const vestBaseCol = isLookingAway ? (v.jerseyBack1 || '#18181b') : (v.jerseyFront1 || '#27272a');
  const isFemale = !!(v && (v.isFemale || v.gender === 'female') && !(p && p.isZombie));
  const fDir = (p && (p.facing === 'left' || p.facing === -1)) ? -1 : 1;
  const strapLeftX = -shoulderHalfW * 0.48;
  const strapRightX = shoulderHalfW * 0.48;
  const scoopCenterX = !isLookingAway ? (cosYaw * 1.0) : (-absSin * 0.8);
  const scoopCenterY = !isLookingAway ? -21.2 : -23.0;

  // Glowny korpus plate carriera (ostrzejszy, kanciasty kroj SAPI V-taper)
  const traceCarrier = () => {
    ctx.beginPath();
    if (isFemale && !isLookingAway && absCos > 0.2) {
      const bustOut = fDir * (shoulderHalfW + 2.30 * absCos);
      const backX = -fDir * shoulderHalfW * 0.92;
      const frontWaist = fDir * (waistHalfW + 0.18);
      const backWaist = -fDir * (waistHalfW + 0.26);
      ctx.moveTo(backWaist, waistY);
      ctx.quadraticCurveTo(backX * 0.88, -13.5, backX, -24.1);
      ctx.lineTo(-fDir * shoulderHalfW * 0.44, -24.1);
      ctx.quadraticCurveTo(scoopCenterX, scoopCenterY, fDir * shoulderHalfW * 0.44, -23.7);
      ctx.lineTo(fDir * shoulderHalfW * 0.84, -22.2);
      ctx.bezierCurveTo(bustOut, -18.2, bustOut * 0.98, -13.4, fDir * waistHalfW * 1.04, -9.8);
      ctx.lineTo(frontWaist, waistY);
      ctx.quadraticCurveTo(0, waistY + 0.8, backWaist, waistY);
    } else {
      const topHalf = shoulderHalfW * 1.02;
      const midHalf = (shoulderHalfW * 0.62 + waistHalfW * 0.38);
      ctx.moveTo(-waistHalfW - 0.1, waistY);
      ctx.lineTo(-midHalf, -14.2);
      ctx.lineTo(-topHalf, -23.8);
      ctx.lineTo(-topHalf * 0.82, -24.6);
      ctx.lineTo(strapLeftX, -24.6);
      ctx.quadraticCurveTo(scoopCenterX, scoopCenterY, strapRightX, -24.6);
      ctx.lineTo(topHalf * 0.82, -24.6);
      ctx.lineTo(topHalf, -23.8);
      ctx.lineTo(midHalf, -14.2);
      ctx.lineTo(waistHalfW + 0.1, waistY);
      ctx.quadraticCurveTo(0, waistY + 0.8, -waistHalfW - 0.1, waistY);
    }
    ctx.closePath();
  };

  traceCarrier();
  ctx.fillStyle = vestBaseCol;
  ctx.fill();

  // Kierunkowy cel-shading: tylny pas cienia kamizelki
  ctx.fillStyle = 'rgba(5, 8, 14, 0.24)';
  ctx.beginPath();
  ctx.moveTo(-fDir * waistHalfW, waistY);
  ctx.lineTo(-fDir * shoulderHalfW, -23.8);
  ctx.lineTo(-fDir * (shoulderHalfW * 0.15), -22.5);
  ctx.lineTo(-fDir * (waistHalfW * 0.12), waistY + 0.4);
  ctx.closePath();
  ctx.fill();

  // Dolny cien plyty SAPI nad pasem
  ctx.fillStyle = 'rgba(5, 8, 14, 0.16)';
  ctx.fillRect(-waistHalfW * 0.9, waistY - 2.6, waistHalfW * 1.8, 2.4);

  // Naramienniki taktyczne (padded shoulder pads)
  const padW = shoulderHalfW * 0.44;
  ctx.fillStyle = '#181e26';
  ctx.fillRect(-shoulderHalfW * 0.94, -24.7, padW, 2.5);
  ctx.fillRect(shoulderHalfW * 0.94 - padW, -24.7, padW, 2.5);
  ctx.strokeStyle = 'rgba(10, 14, 20, 0.60)';
  ctx.lineWidth = 0.85;
  ctx.strokeRect(-shoulderHalfW * 0.94, -24.7, padW, 2.5);
  ctx.strokeRect(shoulderHalfW * 0.94 - padW, -24.7, padW, 2.5);

  // Cienki rim light na przedniej krawedzi kamizelki
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(fDir * (shoulderHalfW * 0.86), -23.4);
  ctx.lineTo(fDir * (waistHalfW * 0.95), waistY - 0.8);
  ctx.stroke();

  // Zewnetrzny kontur kamizelki (hierarchia: czysty grafit 1.75 px)
  traceCarrier();
  ctx.strokeStyle = '#0c1117';
  ctx.lineWidth = 1.75;
  ctx.stroke();

  // Wewnetrzny panel balistyczny SAPI (fazowany ksztalt) + cienki szew
  const plateW = Math.min(shoulderHalfW, waistHalfW) * 1.56;
  ctx.strokeStyle = 'rgba(10, 14, 20, 0.55)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-plateW * 0.34, -21.2);
  ctx.lineTo(plateW * 0.34, -21.2);
  ctx.lineTo(plateW * 0.48, -18.2);
  ctx.lineTo(plateW * 0.50, -5.8);
  ctx.lineTo(-plateW * 0.50, -5.8);
  ctx.lineTo(-plateW * 0.48, -18.2);
  ctx.closePath();
  ctx.stroke();

  // Pasy nosne i tasmy MOLLE (Modular Lightweight Load-carrying Equipment)
  const molleCol = 'rgba(10, 14, 20, 0.52)';
  const molleStitch = 'rgba(255, 255, 255, 0.16)';

  // Pas piersiowy MOLLE 1
  ctx.fillStyle = molleCol;
  ctx.fillRect(-plateW * 0.46, -16.8, plateW * 0.92, 1.75);
  ctx.fillStyle = molleStitch;
  ctx.fillRect(-plateW * 0.18, -16.8, 0.75, 1.75);
  ctx.fillRect(plateW * 0.16, -16.8, 0.75, 1.75);

  // Pas brzuszny MOLLE 2
  ctx.fillStyle = molleCol;
  ctx.fillRect(-plateW * 0.49, -12.4, plateW * 0.98, 1.75);
  ctx.fillStyle = molleStitch;
  ctx.fillRect(-plateW * 0.20, -12.4, 0.75, 1.75);
  ctx.fillRect(plateW * 0.18, -12.4, 0.75, 1.75);

  // Pas dolny MOLLE 3 + kompaktowe kieszenie na magazynki
  ctx.fillStyle = molleCol;
  ctx.fillRect(-plateW * 0.50, -8.1, plateW * 1.0, 1.75);
  ctx.fillStyle = molleStitch;
  ctx.fillRect(-plateW * 0.20, -8.1, 0.75, 1.75);
  ctx.fillRect(plateW * 0.18, -8.1, 0.75, 1.75);

  // Panel rzepu taktycznego / Velcro Morale Patch na klatce piersiowej
  if (!isLookingAway && absCos > 0.25) {
    const patchX = (cosYaw * 1.9) - (plateW * 0.32);
    ctx.fillStyle = '#181e26';
    ctx.fillRect(patchX, -20.2, plateW * 0.64, 2.35);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 0.65;
    ctx.strokeRect(patchX, -20.2, plateW * 0.64, 2.35);
  }
}

export const JETPACK_NOZZLE_CONFIG = Object.freeze({
  PACK_W: 7.5,
  PACK_H: 20,
  PACK_TOP_Y: -22,
  NOZZLE_LEN: 5.0,
  PLUME_INSET: 1.5,
  THROAT_W: 4.2,
  MOUTH_W: 6.4,
  BASE_BACK_TILT_RAD: 0.105,
  MIN_BACK_TILT_RAD: 0.07,
  MAX_BACK_TILT_RAD: 0.155,
  DYN_GIMBAL_SCALE: 0.22,
  REAR_OFFSET_X: 0.45
});

const _nozzleGeomOut = {
  throatX: 0,
  throatY: 0,
  nozzleX: 0,
  nozzleY: 0,
  plumeOriginX: 0,
  plumeOriginY: 0,
  theta: 0,
  angle: Math.PI / 2,
  plumeDx: 0,
  plumeDy: 1
};

/**
 * Wylicza w lokalnym ukladzie tulowia (srodek bioder = (0,0), +Y w dol, +facingDir w przod)
 * dokladny punkt wylotu dyszy, osadzenie plomienia w kielichu oraz wyprostowana os dyszy.
 */
export function computeJetpackNozzleGeometry(p, facingDir = 1, waistHalfW = 5.0, isLookingAway = false, out = null) {
  const dst = out || _nozzleGeomOut;
  const fDir = (facingDir === 'left' || facingDir < 0) ? -1 : 1;
  const backSign = -fDir;

  if (isLookingAway) {
    dst.throatX = 0;
    dst.throatY = JETPACK_NOZZLE_CONFIG.PACK_TOP_Y + 18;
    dst.nozzleX = 0;
    dst.nozzleY = dst.throatY + 4.5;
    dst.plumeOriginX = 0;
    dst.plumeOriginY = dst.nozzleY - JETPACK_NOZZLE_CONFIG.PLUME_INSET;
    dst.theta = 0;
    dst.angle = Math.PI / 2;
    dst.plumeDx = 0;
    dst.plumeDy = 1;
    return dst;
  }

  const wHalf = (typeof waistHalfW === 'number' && Number.isFinite(waistHalfW) && waistHalfW > 0) ? waistHalfW : 5.0;
  const anchorX = backSign * (wHalf * 0.85);
  const outerX = anchorX + backSign * JETPACK_NOZZLE_CONFIG.PACK_W;
  const throatX = (anchorX + outerX) * 0.5 + backSign * JETPACK_NOZZLE_CONFIG.REAR_OFFSET_X;
  const throatY = JETPACK_NOZZLE_CONFIG.PACK_TOP_Y + JETPACK_NOZZLE_CONFIG.PACK_H;

  const rawDyn = (p && p.raptorFlight && Number.isFinite(p.raptorFlight.nozzleAngleOffset))
    ? p.raptorFlight.nozzleAngleOffset
    : 0;
  // W Canvas 2D obrot osi +Y o +theta daje (-sin(theta), cos(theta));
  // utrzymujemy os wyprostowana wzdluz butli z subtelnym pochyleniem kielicha 4-9 deg.
  const rawTheta = fDir * JETPACK_NOZZLE_CONFIG.BASE_BACK_TILT_RAD + rawDyn * JETPACK_NOZZLE_CONFIG.DYN_GIMBAL_SCALE;
  const clampedBack = Math.max(
    JETPACK_NOZZLE_CONFIG.MIN_BACK_TILT_RAD,
    Math.min(JETPACK_NOZZLE_CONFIG.MAX_BACK_TILT_RAD, rawTheta * fDir)
  );
  const theta = fDir * clampedBack;
  const plumeDx = -Math.sin(theta);
  const plumeDy = Math.cos(theta);

  dst.throatX = throatX;
  dst.throatY = throatY;
  dst.nozzleX = throatX + plumeDx * JETPACK_NOZZLE_CONFIG.NOZZLE_LEN;
  dst.nozzleY = throatY + plumeDy * JETPACK_NOZZLE_CONFIG.NOZZLE_LEN;
  dst.plumeOriginX = dst.nozzleX - plumeDx * JETPACK_NOZZLE_CONFIG.PLUME_INSET;
  dst.plumeOriginY = dst.nozzleY - plumeDy * JETPACK_NOZZLE_CONFIG.PLUME_INSET;
  dst.theta = theta;
  dst.angle = Math.PI / 2 + theta;
  dst.plumeDx = plumeDx;
  dst.plumeDy = plumeDy;
  return dst;
}

/**
 * Zwraca pozycje dyszy jetpacka i kat wylotu w przestrzeni swiata postaci
 */
export function getJetpackNozzlePos(p) {
  const hipX = p.x + p.w / 2;
  const hipY = p.y + p.h - 40 + (p.pelvisY || 0);
  const facingDir = (p.facing === 'left' || p.facing === -1) ? -1 : 1;
  const tilt = (p.pose && p.pose.torsoTilt !== undefined)
    ? p.pose.torsoTilt
    : (p.torsoTilt || 0);

  const geo = computeJetpackNozzleGeometry(p, facingDir, 5.0, false);
  const cosA = Math.cos(tilt);
  const sinA = Math.sin(tilt);
  let wx = hipX + (geo.nozzleX * cosA - geo.nozzleY * sinA);
  let wy = hipY + (geo.nozzleX * sinA + geo.nozzleY * cosA);
  let worldAngle = tilt + geo.angle;

  // Uwzglednij pelny obrot sylwetki Iron Mana w Turbo wokol (hipX, hipY - 8)
  if (!p.isRolling && !p.isDead && !p.isProne && !p.onGround) {
    let turboRot = 0;
    if (typeof p.turboBodyAngle === 'number' && Number.isFinite(p.turboBodyAngle)) {
      turboRot = p.turboBodyAngle;
    } else {
      const tInt = (typeof p.turboIntensity === 'number' && p.turboIntensity > 0)
        ? Math.min(1, p.turboIntensity)
        : 0;
      if (tInt > 0.005 && typeof p.turboFlightAngle === 'number' && Number.isFinite(p.turboFlightAngle)) {
        const easeOut = tInt * (2 - tInt);
        turboRot = p.turboFlightAngle * easeOut;
      }
    }
    if (Math.abs(turboRot) > 0.002) {
      const pivotY = hipY - 8;
      const dxP = wx - hipX;
      const dyP = wy - pivotY;
      const cosR = Math.cos(turboRot);
      const sinR = Math.sin(turboRot);
      wx = hipX + (dxP * cosR - dyP * sinR);
      wy = pivotY + (dxP * sinR + dyP * cosR);
      worldAngle += turboRot;
    }
  }

  const noz = _jetpackNozzleScratch;
  noz.x = wx; noz.y = wy; noz.angle = worldAngle;
  return noz;
}

const _plumeOpts = { dynamicRaptor: true, boost: false, jukeBoost: false, turboIntensity: 0, tipBend: 0 };

const _jetpackNozzleScratch = { x: 0, y: 0, angle: 0 };

/**
 * Rysuje plecak odrzutowy (Jetpack) z paskami, dyszami, plomieniem i 4-segmentowym wskaznikiem paliwa LED
 */
export function drawJetpack(ctx, p, facingDir, isLookingAway, absCos, absSin, waistHalfW, shoulderHalfW, v = {}) {
  if (!hasJetpackEquipped(p) && !v.forceJetpackBackpack) {
    return;
  }

  const rf = p.raptorFlight;
  const isJuking = !!(rf && rf.jukeTimer > 0);
  const isIgniting = !!(rf && rf.ignitionTimer > 0);
  const turboInt = (!p.isRolling && typeof p.turboIntensity === 'number' && p.turboIntensity > 0)
    ? Math.min(1, p.turboIntensity)
    : 0;
  const isTurbo = !p.isRolling && (!!p.isTurboFlying || turboInt > 0.05);
  const isTurboLed = !p.isRolling && (!!p.isTurboFlying || turboInt > 0.15);
  const isFiring = !p.isRolling && (!!p.isJetpacking || isJuking || isTurbo);
  const nozzleAngle = Math.PI / 2 + (rf?.nozzleAngleOffset || 0) * JETPACK_NOZZLE_CONFIG.DYN_GIMBAL_SCALE;
  const plumePower = (isJuking || isTurbo) ? Math.max(1.2, p.jetpackPower || 1.2) : (p.jetpackPower || 1.0);
  _plumeOpts.boost = isJuking || isIgniting || isTurbo;
  _plumeOpts.jukeBoost = isJuking;
  _plumeOpts.turboIntensity = turboInt;
  _plumeOpts.tipBend = 0;
  const isHost = (p.team === 'CYAN' || (!p.team && (p.isLocal !== false)));
  const defaultCol = isHost ? '#00e5ff' : '#f97316';
  const flameCol = v.jetpackColor || p.customVisuals?.jetpackColor || defaultCol;
  const flamePal = getJetpackFlamePalette(flameCol);
  const themeColor = flamePal.base;

  const maxJet = p.jetMax || 144;
  const curJet = Math.max(0, p.jetFuel ?? 0);
  const jetRatio = Math.max(0, Math.min(1, curJet / maxJet));

  // Segmentowy wskaznik paliwa (4 segmenty LED w stylu retro / sci-fi)
  const isLowFuel = curJet > 0 && jetRatio < 0.20;
  const timeNow = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const blinkLow = !isLowFuel || (Math.floor(timeNow / 150) % 2 === 0);

  const getSegmentColor = (idx) => {
    if (isTurboLed) return idx >= 2 ? '#7ef9ff' : '#00e5ff';
    if (idx === 0) return isLowFuel ? '#ef4444' : (jetRatio < 0.35 ? '#f59e0b' : themeColor);
    if (idx === 1) return (jetRatio < 0.50 ? '#f59e0b' : themeColor);
    return themeColor;
  };

  const isSegmentLit = (idx) => {
    if (idx === 0) return curJet > 0.01 && blinkLow;
    if (idx === 1) return jetRatio >= 0.25;
    if (idx === 2) return jetRatio >= 0.50;
    if (idx === 3) return jetRatio >= 0.75;
    return false;
  };

  ctx.save();

  if (isLookingAway) {
    // Widok z tylu (obie dysze i korpus plecaka widoczny centralnie na plecach)
    const packW = 14;
    const packH = 20;
    const packX = -packW / 2;
    const packY = -22;

    ctx.fillStyle = '#262f3b';
    ctx.strokeStyle = '#0c1117';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(packX, packY, packW, packH, 3);
    else ctx.rect(packX, packY, packW, packH);
    ctx.fill();
    ctx.stroke();

    // Dwa zbiorniki paliwa (lewy i prawy cylinder)
    const tankW = 5.2;
    const tankH = 18;
    for (let ti = 0; ti < _JETPACK_TANK_X.length; ti++) {
      const tx = _JETPACK_TANK_X[ti];
      ctx.fillStyle = '#334155';
      ctx.fillRect(tx, packY + 1, tankW, tankH);
      ctx.fillStyle = 'rgba(5, 8, 14, 0.26)';
      ctx.fillRect(tx, packY + 1, tankW * 0.42, tankH);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(tx + tankW - 1.1, packY + 1.4, 0.8, tankH - 0.8);
      ctx.strokeStyle = '#0c1117';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(tx, packY + 1, tankW, tankH);

      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(tx + 1, packY - 1.5, tankW - 2, 2.5);

      const nzX = tx + 0.4;
      const nzY = packY + tankH;
      const nzW = tankW - 0.8;
      const nzH = 4.5;

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(nzX + 0.6, nzY);
      ctx.lineTo(nzX + nzW - 0.6, nzY);
      ctx.lineTo(nzX + nzW + 0.8, nzY + nzH);
      ctx.lineTo(nzX - 0.8, nzY + nzH);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0c1117';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      if (isFiring) {
        drawJetpackThrustPlume(
          ctx,
          nzX + nzW * 0.5,
          nzY + nzH - JETPACK_NOZZLE_CONFIG.PLUME_INSET,
          nzW,
          nozzleAngle,
          plumePower,
          flamePal,
          _plumeOpts
        );
      }
    }

    // WSKAZNIK STANU PALIWA: 4 SEGMENTY LED W CENTRALNEJ KIESZENI
    const panelW = 4.0;
    const panelH = 14.5;
    const panelX = -panelW / 2;
    const panelY = packY + 2.8;

    ctx.fillStyle = '#050811';
    ctx.fillRect(panelX, panelY, panelW, panelH);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 0.6;
    ctx.strokeRect(panelX, panelY, panelW, panelH);

    const segW = 2.8;
    const segH = 2.2;
    const segX = -segW / 2;

    for (let i = 0; i < 4; i++) {
      const sY = panelY + _JETPACK_SEG_Y[i];
      const lit = isSegmentLit(i);

      if (lit) {
        const segCol = getSegmentColor(i);
        ctx.fillStyle = segCol;
        ctx.fillRect(segX, sY, segW, segH);

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(segX + 0.5, sY + 0.5, segW - 1.0, segH - 1.0);
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(segX, sY, segW, segH);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 0.4;
        ctx.strokeRect(segX, sY, segW, segH);
      }
    }
  } else {
    // Widok z boku / profilu (plecak przylegajacy do plecow)
    const backSign = -facingDir;
    const packW = 7.5;
    const packH = 20;
    const packTopY = -22;
    const packBottomY = packTopY + packH;
    const anchorX = backSign * (waistHalfW * 0.85);
    const outerX = anchorX + backSign * packW;
    const leftX = Math.min(anchorX, outerX);
    const rightX = Math.max(anchorX, outerX);

    // 1. Paski montazowe / uprzaz taktyczna
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(anchorX, packTopY + 2);
    ctx.lineTo(facingDir * (shoulderHalfW * 0.4), packTopY + 3);
    ctx.moveTo(anchorX, 0);
    ctx.lineTo(facingDir * (waistHalfW * 0.3), 1);
    ctx.stroke();

    // 2. Glowny korpus zbiornika jetpacka (plaski cel-shading + rim light, ZERO gradientow)
    ctx.fillStyle = '#262f3b';
    ctx.strokeStyle = '#0c1117';
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(leftX, packTopY, packW, packH, _JETPACK_RADII);
    } else {
      ctx.rect(leftX, packTopY, packW, packH);
    }
    ctx.fill();

    // Tylny cien cylindra + przedni rim light
    const shadeX = facingDir > 0 ? leftX + 0.5 : (rightX - packW * 0.44);
    ctx.fillStyle = 'rgba(5, 8, 14, 0.28)';
    ctx.fillRect(shadeX, packTopY + 0.8, packW * 0.40, packH - 1.6);
    const rimX = facingDir > 0 ? (rightX - 1.4) : (leftX + 0.6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(rimX, packTopY + 1.2, 0.85, packH - 2.4);

    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(leftX, packTopY, packW, packH, _JETPACK_RADII);
    } else {
      ctx.rect(leftX, packTopY, packW, packH);
    }
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.fillRect(leftX + 1.2, packTopY - 2.0, packW - 2.4, 2.5);
    ctx.lineWidth = 0.9;
    ctx.strokeRect(leftX + 1.2, packTopY - 2.0, packW - 2.4, 2.5);

    ctx.fillStyle = '#181e26';
    ctx.fillRect(leftX, packTopY + 6, packW, 1.8);
    ctx.fillRect(leftX, packTopY + 13, packW, 1.8);

    // WSKAZNIK STANU PALIWA: 4 SEGMENTY LED W PROFILU PLECAKA
    const panelW = 3.0;
    const panelH = 14.5;
    const panelX = (facingDir > 0 ? leftX + 0.6 : rightX - panelW - 0.6);
    const panelY = packTopY + 2.8;

    ctx.fillStyle = '#050811';
    ctx.fillRect(panelX, panelY, panelW, panelH);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 0.6;
    ctx.strokeRect(panelX, panelY, panelW, panelH);

    const segW = 2.0;
    const segH = 2.2;
    const segX = panelX + (panelW - segW) / 2;

    for (let i = 0; i < 4; i++) {
      const sY = panelY + _JETPACK_SEG_Y[i];
      const lit = isSegmentLit(i);

      if (lit) {
        const segCol = getSegmentColor(i);
        ctx.fillStyle = segCol;
        ctx.fillRect(segX, sY, segW, segH);

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(segX + 0.4, sY + 0.4, segW - 0.8, segH - 0.8);
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(segX, sY, segW, segH);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 0.4;
        ctx.strokeRect(segX, sY, segW, segH);
      }
    }

    // 3. Stozkowa dysza wylotowa (nozzle) w osi butli plecaka (subtelny kat kielicha 4-9 deg)
    const nzGeo = computeJetpackNozzleGeometry(p, facingDir, waistHalfW, false);
    const nzH = JETPACK_NOZZLE_CONFIG.NOZZLE_LEN;
    const throatW = JETPACK_NOZZLE_CONFIG.THROAT_W;
    const mouthW = JETPACK_NOZZLE_CONFIG.MOUTH_W;

    ctx.save();
    ctx.translate(nzGeo.throatX, nzGeo.throatY);
    ctx.rotate(nzGeo.theta);

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(-throatW / 2, 0);
    ctx.lineTo(throatW / 2, 0);
    ctx.lineTo(mouthW / 2, nzH);
    ctx.lineTo(-mouthW / 2, nzH);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.strokeStyle = isTurbo ? '#38bdf8' : '#d97706';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-mouthW / 2, nzH);
    ctx.lineTo(mouthW / 2, nzH);
    ctx.stroke();
    ctx.restore();

    if (isFiring) {
      const vx = Number.isFinite(p.vx) ? p.vx : 0;
      const vy = Number.isFinite(p.vy) ? p.vy : 0;
      const torsoTilt = (p.pose && typeof p.pose.torsoTilt === 'number') ? p.pose.torsoTilt : (p.torsoTilt || 0);
      let worldPlumeAngle = torsoTilt + nzGeo.angle;
      if (turboInt > 0.005 && typeof p.turboFlightAngle === 'number' && Number.isFinite(p.turboFlightAngle)) {
        const easeOut = turboInt * (2 - turboInt);
        worldPlumeAngle += p.turboFlightAngle * easeOut;
      }
      const airCross = -vx * Math.sin(worldPlumeAngle) + vy * Math.cos(worldPlumeAngle);
      _plumeOpts.tipBend = Math.max(-1, Math.min(1, airCross / 14.0));

      drawJetpackThrustPlume(
        ctx,
        nzGeo.plumeOriginX,
        nzGeo.plumeOriginY,
        mouthW,
        nzGeo.angle,
        plumePower,
        flamePal,
        _plumeOpts
      );
    }
  }

  ctx.restore();
}
