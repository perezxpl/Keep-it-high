// =========================================================================
// ARENAS/ARENA2/TUNNELTHERMALXRAY.JS - ZYWA TERMOWIZJA FLIR Z IK POSTACI
// Wlacza sie wylacznie w zakrytych odcinkach rur foreground (0 nakladki w dziurach).
// ZERO ctx.clip(), ZERO ctx.rotate(), ZERO filter, ZERO shadowBlur, ZERO alokacji GC, ZERO EMOJIS.
// =========================================================================

import { ARENA_2_LABYRINTH_V8 } from './layout.js';
import { getKitbashSpriteDef } from './kitbashCatalog.js';
import { solve2BoneIK } from '../../player/ik.js';

const _holeRect = { x: 0, y: 0, w: 0, h: 0 };
let _thermalAlpha = 0;

export function resetArena2ThermalXrayState() {
  _thermalAlpha = 0;
}

export function isEntityInsideArena2Tunnel(entity, segments = ARENA_2_LABYRINTH_V8.tunnelSegments) {
  if (!entity || !segments) return false;
  if (typeof entity.x !== 'number' || typeof entity.y !== 'number') return false;
  const pw = entity.w || 24;
  const ph = (entity.staggerTimer > 0)
    ? 15
    : (entity.isProne ? (entity.hitboxHeight || 26) : (entity.h || 70));
  const px = entity.x;
  const py = entity.y;

  for (let i = 0; i < segments.length; i++) {
    const t = segments[i];
    if (px + pw > t.x && px < t.x + t.w && py + ph > t.y && py < t.y + t.h) {
      return true;
    }
  }
  return false;
}

export function shouldRenderTunnelXrayForEntity(entity, localPlayerRef, segments = ARENA_2_LABYRINTH_V8.tunnelSegments) {
  if (!entity) return false;
  if (entity.isBot || entity.isRemote || entity.isZombie) return false;
  if (entity.isDead || entity.dead) return false;
  if (typeof entity.hp === 'number' && entity.hp <= 0) return false;

  const ref = localPlayerRef !== undefined
    ? localPlayerRef
    : ((typeof window !== 'undefined' && window.player) ? window.player : null);
  if (ref && entity !== ref) return false;

  return isEntityInsideArena2Tunnel(entity, segments);
}

export function transformNormRectByProp(norm, prop, out = _holeRect) {
  const u0 = norm.x;
  const v0 = norm.y;
  const u1 = norm.x + norm.w;
  const v1 = norm.y + norm.h;

  const nu0 = prop.flipX ? (1 - u1) : u0;
  const nu1 = prop.flipX ? (1 - u0) : u1;
  const nv0 = v0;
  const nv1 = v1;

  const normRot = ((Math.round(Number(prop.rot) || 0) % 360) + 360) % 360;
  let rx0, ry0, rx1, ry1;
  if (normRot === 90) {
    rx0 = 1 - nv1; ry0 = nu0; rx1 = 1 - nv0; ry1 = nu1;
  } else if (normRot === 180) {
    rx0 = 1 - nu1; ry0 = 1 - nv1; rx1 = 1 - nu0; ry1 = 1 - nv0;
  } else if (normRot === 270) {
    rx0 = nv0; ry0 = 1 - nu1; rx1 = nv1; ry1 = 1 - nu0;
  } else {
    rx0 = nu0; ry0 = nv0; rx1 = nu1; ry1 = nv1;
  }

  out.x = prop.x + rx0 * prop.w;
  out.y = prop.y + ry0 * prop.h;
  out.w = (rx1 - rx0) * prop.w;
  out.h = (ry1 - ry0) * prop.h;
  return out;
}

export function isPointOccludedByForegroundProps(cx, cy, props) {
  if (!Array.isArray(props) || props.length === 0) return false;

  // Przebieg 1: strefy otworow wylomow (z marginesem 10 px) -> ZERO termowizji w dziurze!
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p || p.layer !== 'foreground') continue;
    const def = getKitbashSpriteDef(p.sprite);
    if (!def || !def.breachHoleNorm) continue;
    const hr = transformNormRectByProp(def.breachHoleNorm, p, _holeRect);
    if (cx >= hr.x - 10 && cx <= hr.x + hr.w + 10 && cy >= hr.y - 10 && cy <= hr.y + hr.h + 10) {
      return false;
    }
  }

  // Przebieg 2: zakryty korpus rury/kolanka foreground (wciecie 12 px od koncow osi)
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p || p.layer !== 'foreground') continue;
    const insetX = p.w >= p.h ? Math.min(12, p.w * 0.25) : Math.min(4, p.w * 0.15);
    const insetY = p.h > p.w ? Math.min(12, p.h * 0.25) : Math.min(4, p.h * 0.15);
    if (cx >= p.x + insetX && cx <= p.x + p.w - insetX && cy >= p.y + insetY && cy <= p.y + p.h - insetY) {
      return true;
    }
  }
  return false;
}

function drawThermalLimbPass(ctx, hipX, hipY, shX, shY, headX, headY, headR, isProne, fDir,
  fKneeX, fKneeY, fFootX, fFootY, bKneeX, bKneeY, bFootX, bFootY,
  fElbX, fElbY, fWrX, fWrY, bElbX, bElbY, bWrX, bWrY,
  gunEndX, gunEndY, torsoW, limbW, headExpand, strokeColor, fillColor) {
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = fillColor;

  ctx.lineWidth = limbW;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY); ctx.lineTo(bKneeX, bKneeY); ctx.lineTo(bFootX, bFootY);
  ctx.moveTo(shX, shY); ctx.lineTo(bElbX, bElbY); ctx.lineTo(bWrX, bWrY);
  ctx.moveTo(hipX, hipY); ctx.lineTo(fKneeX, fKneeY); ctx.lineTo(fFootX, fFootY);
  ctx.moveTo(shX, shY); ctx.lineTo(fElbX, fElbY); ctx.lineTo(fWrX, fWrY);
  ctx.stroke();

  ctx.lineWidth = torsoW;
  ctx.beginPath();
  if (isProne) {
    ctx.moveTo(hipX - fDir * 4, hipY); ctx.lineTo(shX + fDir * 2, shY);
  } else {
    ctx.moveTo(hipX, hipY); ctx.lineTo(shX, shY);
  }
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(headX, headY, headR + headExpand, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = Math.max(1.8, limbW * 0.55);
  ctx.beginPath();
  ctx.moveTo(fWrX, fWrY); ctx.lineTo(gunEndX, gunEndY);
  ctx.stroke();
}

export function drawLocalPlayerThermalVision(ctx, lp, alpha = 1.0) {
  if (!ctx || !lp || alpha <= 0.01) return;

  const pw = lp.w || 24;
  const rawH = (lp.staggerTimer > 0) ? 15 : (lp.isProne ? (lp.hitboxHeight || 26) : (lp.h || 70));
  const fDir = (lp.facing < 0) ? -1 : 1;
  const isProne = !!(lp.isProne || lp.staggerTimer > 0);
  const feetY = lp.y + rawH;
  const cx = lp.x + pw * 0.5;
  const pose = lp.pose || null;
  const tilt = (pose && typeof pose.torsoTilt === 'number') ? pose.torsoTilt : (lp.torsoTilt || 0);

  let hipX, hipY, shX, shY, headX, headY, headR;
  if (isProne) {
    hipX = cx - fDir * 8;
    hipY = feetY - 10;
    shX = cx + fDir * 9;
    shY = feetY - 11;
    headX = (lp.head && typeof lp.head.x === 'number') ? lp.head.x : (shX + fDir * 9);
    headY = (lp.head && typeof lp.head.y === 'number') ? lp.head.y : (shY - 2);
    headR = 5.5;
  } else {
    hipX = cx;
    hipY = feetY - 40 + (lp.pelvisY || 0);
    shX = hipX + Math.sin(tilt) * 20;
    shY = hipY - Math.cos(tilt) * 20;
    headX = (lp.head && typeof lp.head.x === 'number') ? lp.head.x : (hipX + Math.sin(tilt) * 32);
    headY = (lp.head && typeof lp.head.y === 'number') ? lp.head.y : (hipY - Math.cos(tilt) * 32);
    headR = 6.2;
  }

  const thighL = lp.thighLen || 25;
  const shinL = lp.shinLen || 24;
  const fTargetX = (pose && typeof pose.footFrontX === 'number') ? pose.footFrontX : (isProne ? (hipX - fDir * 24) : (cx + fDir * 5));
  const fTargetY = (pose && typeof pose.footFrontY === 'number') ? pose.footFrontY : feetY;
  const bTargetX = (pose && typeof pose.footBackX === 'number') ? pose.footBackX : (isProne ? (hipX - fDir * 20) : (cx - fDir * 5));
  const bTargetY = (pose && typeof pose.footBackY === 'number') ? pose.footBackY : feetY;

  const ikF = solve2BoneIK(hipX, hipY, fTargetX, fTargetY, thighL, shinL, fDir, -1, isProne);
  const ikB = solve2BoneIK(hipX, hipY, bTargetX, bTargetY, thighL, shinL, fDir, -1, isProne);

  const upperL = lp.upperArmLen || 14;
  const foreL = lp.forearmLen || 13;
  const fSwing = (pose && typeof pose.armFrontSwing === 'number') ? pose.armFrontSwing : 0.45;
  const fElbowA = (pose && typeof pose.armFrontElbow === 'number') ? pose.armFrontElbow : 0.7;
  const bSwing = (pose && typeof pose.armBackSwing === 'number') ? pose.armBackSwing : -0.25;
  const bElbowA = (pose && typeof pose.armBackElbow === 'number') ? pose.armBackElbow : 0.4;

  const fElbX = shX + Math.sin(fSwing) * upperL * fDir;
  const fElbY = shY + Math.cos(fSwing) * upperL;
  const fWrX = fElbX + Math.sin(fSwing + fElbowA) * foreL * fDir;
  const fWrY = fElbY + Math.cos(fSwing + fElbowA) * foreL;

  const bElbX = shX + Math.sin(bSwing) * upperL * fDir;
  const bElbY = shY + Math.cos(bSwing) * upperL;
  const bWrX = bElbX + Math.sin(bSwing + bElbowA) * foreL * fDir;
  const bWrY = bElbY + Math.cos(bSwing + bElbowA) * foreL;

  let aimAngle;
  if (typeof lp.aimAngle === 'number' && Number.isFinite(lp.aimAngle)) {
    aimAngle = lp.aimAngle;
  } else if (typeof lp.aimX === 'number' && typeof lp.aimY === 'number') {
    aimAngle = Math.atan2(lp.aimY - shY, lp.aimX - shX);
  } else {
    aimAngle = fDir < 0 ? Math.PI : 0;
  }
  const gunLen = 24;
  const gunEndX = fWrX + Math.cos(aimAngle) * gunLen;
  const gunEndY = fWrY + Math.sin(aimAngle) * gunLen;

  ctx.save();
  try {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Warstwa 1: Chlodna otoczka termiczna (fiolet/granat FLIR)
    ctx.globalAlpha = 0.34 * alpha;
    drawThermalLimbPass(
      ctx, hipX, hipY, shX, shY, headX, headY, headR, isProne, fDir,
      ikF.kneeX, ikF.kneeY, ikF.footX, ikF.footY, ikB.kneeX, ikB.kneeY, ikB.footX, ikB.footY,
      fElbX, fElbY, fWrX, fWrY, bElbX, bElbY, bWrX, bWrY,
      gunEndX, gunEndY, 13, 8, 4.5, '#6d28d9', '#6d28d9'
    );

    // Warstwa 2: Cieplo ciala (pomaranczowo-czerwony FLIR)
    ctx.globalAlpha = 0.78 * alpha;
    drawThermalLimbPass(
      ctx, hipX, hipY, shX, shY, headX, headY, headR, isProne, fDir,
      ikF.kneeX, ikF.kneeY, ikF.footX, ikF.footY, ikB.kneeX, ikB.kneeY, ikB.footX, ikB.footY,
      fElbX, fElbY, fWrX, fWrY, bElbX, bElbY, bWrX, bWrY,
      gunEndX, gunEndY, 8.5, 5, 1.5, '#f97316', '#f97316'
    );

    // Warstwa 3: Goracy rdzen (zolto-bialy FLIR)
    ctx.globalAlpha = 0.92 * alpha;
    drawThermalLimbPass(
      ctx, hipX, hipY, shX, shY, headX, headY, headR, isProne, fDir,
      ikF.kneeX, ikF.kneeY, ikF.footX, ikF.footY, ikB.kneeX, ikB.kneeY, ikB.footX, ikB.footY,
      fElbX, fElbY, fWrX, fWrY, bElbX, bElbY, bWrX, bWrY,
      gunEndX, gunEndY, 4.5, 2.2, -1.2, '#fef08a', '#fef9c3'
    );

    // Celownik konca lufy + goracy blysk wystrzalu
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#fef08a';
    ctx.strokeRect(gunEndX - 3, gunEndY - 3, 6, 6);
    if ((lp.muzzleFlashTimer && lp.muzzleFlashTimer > 0) || lp.isShooting) {
      ctx.globalAlpha = 0.96 * alpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gunEndX, gunEndY, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Goracy stozek termiczny jetpacka / ZRYW / Rocket Boots
    const isJuke = !!(lp.raptorFlight && lp.raptorFlight.jukeTimer > 0);
    const isJetActive = Boolean(
      lp.isJetpacking || lp.jetpackActive || lp.isThrusting || isJuke ||
      (lp.rocketBoots && lp.rocketBoots.dashing)
    );
    if (isJetActive) {
      const nozX = shX - fDir * 6;
      const nozY = shY + 5;
      const nozAngle = (Math.PI * 0.5) + (lp.raptorFlight ? (lp.raptorFlight.nozzleAngleOffset || 0) : 0);
      const dirX = Math.cos(nozAngle);
      const dirY = Math.sin(nozAngle);
      const perpX = -dirY;
      const perpY = dirX;
      const flameLen = isJuke ? 24 : 16;
      const tipX = nozX + dirX * flameLen;
      const tipY = nozY + dirY * flameLen;

      ctx.globalAlpha = 0.85 * alpha;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(nozX + perpX * 4.5, nozY + perpY * 4.5);
      ctx.lineTo(nozX - perpX * 4.5, nozY - perpY * 4.5);
      ctx.lineTo(tipX, tipY);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = 0.96 * alpha;
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.moveTo(nozX + perpX * 2.2, nozY + perpY * 2.2);
      ctx.lineTo(nozX - perpX * 2.2, nozY - perpY * 2.2);
      ctx.lineTo(nozX + dirX * (flameLen * 0.65), nozY + dirY * (flameLen * 0.65));
      ctx.closePath();
      ctx.fill();
    }

    ctx.globalAlpha = 1.0;
  } finally {
    ctx.restore();
  }
}

export function updateAndDrawArena2ThermalXray(ctx, lp, kitbashProps, hideLegacy) {
  if (!ctx || !lp) return;
  if (lp.isBot || lp.isRemote || lp.isZombie || lp.isDead || lp.dead || (typeof lp.hp === 'number' && lp.hp <= 0)) {
    _thermalAlpha = 0;
    return;
  }

  const pw = lp.w || 24;
  const rawH = (lp.staggerTimer > 0) ? 15 : (lp.isProne ? (lp.hitboxHeight || 26) : (lp.h || 70));
  const cx = lp.x + pw * 0.5;
  const torsoCy = lp.y + rawH * 0.45;

  const isOccluded = (hideLegacy && Array.isArray(kitbashProps) && kitbashProps.length > 0)
    ? isPointOccludedByForegroundProps(cx, torsoCy, kitbashProps)
    : isEntityInsideArena2Tunnel(lp, ARENA_2_LABYRINTH_V8.tunnelSegments);

  if (hideLegacy && Array.isArray(kitbashProps) && kitbashProps.length > 0) {
    _thermalAlpha = isOccluded ? Math.min(1, _thermalAlpha + 0.16) : Math.max(0, _thermalAlpha - 0.16);
    if (_thermalAlpha > 0.01) {
      drawLocalPlayerThermalVision(ctx, lp, _thermalAlpha);
    }
  } else if (isOccluded) {
    _thermalAlpha = 1;
    drawLocalPlayerThermalVision(ctx, lp, 1);
  } else {
    _thermalAlpha = 0;
  }
}
