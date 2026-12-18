// =========================================================================
// ARENAS/ARENA2/TUNNELTHERMALXRAY.JS - MIEKKA BIALA TERMOWIZJA (WHITE-HOT FLIR)
// Low-res bufor 44x44 (naturalny blur bez ctx.filter/shadowBlur), 0 broni, 0 EMOJIS.
// =========================================================================

import { ARENA_2_LABYRINTH_V8, ARENA_2_TUNNEL_INTERIOR_ZONES } from './layout.js';
import { getKitbashSpriteDef } from './kitbashCatalog.js';
import { solve2BoneIK } from '../../player/ik.js';
import { pointInPolygon } from '../../obstacles/polygonCollision.js';

const THERMAL_BUF_SIZE = 44;
const THERMAL_WORLD_SPAN = 140;
const THERMAL_HALF_SPAN = THERMAL_WORLD_SPAN * 0.5;
const THERMAL_SCALE = THERMAL_BUF_SIZE / THERMAL_WORLD_SPAN;

const _holeRect = { x: 0, y: 0, w: 0, h: 0 };
let _thermalAlpha = 0;
let _thermalBufCanvas = null;
let _thermalBufCtx = null;
let _thermalBufTried = false;

function getThermalBufferCtx() {
  if (_thermalBufTried) return _thermalBufCtx;
  _thermalBufTried = true;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    if (c && typeof c.getContext === 'function') {
      c.width = THERMAL_BUF_SIZE;
      c.height = THERMAL_BUF_SIZE;
      const bctx = c.getContext('2d');
      if (bctx) {
        _thermalBufCanvas = c;
        _thermalBufCtx = bctx;
      }
    }
  }
  return _thermalBufCtx;
}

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

export function isPointInsideArena2TunnelCollisionInterior(cx, cy, zones = ARENA_2_TUNNEL_INTERIOR_ZONES) {
  if (!zones || typeof cx !== 'number' || typeof cy !== 'number') return false;
  const rects = zones.rects;
  if (Array.isArray(rects)) {
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) {
        return true;
      }
    }
  }
  const elbows = zones.elbows;
  if (Array.isArray(elbows)) {
    for (let i = 0; i < elbows.length; i++) {
      const e = elbows[i];
      if (cx < e.minX || cx > e.maxX || cy < e.minY || cy > e.maxY) continue;
      if (pointInPolygon(cx, cy, e.polygon)) {
        return true;
      }
    }
  }
  return false;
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
    if (p.sprite === 'cu_weld_ring' || p.sprite === 'st_weld_ring' || p.sprite === 'weld_ring') continue;
    const def = getKitbashSpriteDef(p.sprite);
    if (def && def.isDecal) continue;

    if (p.sprite === 'cu_elbow' || p.sprite === 'st_elbow') {
      if (p.w <= 0 || p.h <= 0) continue;
      const rx = (cx - p.x) / p.w;
      const ry = (cy - p.y) / p.h;
      if (rx < 0 || rx > 1 || ry < 0 || ry > 1) continue;
      const normRot = ((Math.round(Number(p.rot) || 0) % 360) + 360) % 360;
      let nu, nv;
      if (normRot === 90) {
        nu = ry; nv = 1 - rx;
      } else if (normRot === 180) {
        nu = 1 - rx; nv = 1 - ry;
      } else if (normRot === 270) {
        nu = 1 - ry; nv = rx;
      } else {
        nu = rx; nv = ry;
      }
      const u = p.flipX ? (1 - nu) : nu;
      const v = nv;
      const r = Math.hypot(u, 1 - v);
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && r >= 0.35 && r <= 1.03) {
        return true;
      }
      continue;
    }

    const hasHole = !!(def && def.breachHoleNorm);
    const insetX = hasHole
      ? Math.min(4, p.w * 0.1)
      : (p.w >= p.h ? Math.min(12, p.w * 0.25) : Math.min(4, p.w * 0.15));
    const insetY = hasHole
      ? Math.min(4, p.h * 0.1)
      : (p.h > p.w ? Math.min(12, p.h * 0.25) : Math.min(4, p.h * 0.15));
    if (cx >= p.x + insetX && cx <= p.x + p.w - insetX && cy >= p.y + insetY && cy <= p.y + p.h - insetY) {
      return true;
    }
  }
  return false;
}

function drawWhiteHotBodyPass(
  tctx, s, ox, oy,
  hipX, hipY, shX, shY, headX, headY, headR, isProne, fDir,
  fKneeX, fKneeY, fFootX, fFootY, bKneeX, bKneeY, bFootX, bFootY,
  fElbX, fElbY, fWrX, fWrY, bElbX, bElbY, bWrX, bWrY,
  torsoW, neckW, thighW, shinW, armW, headExpand, color, coreOnly
) {
  tctx.strokeStyle = color;
  tctx.fillStyle = color;

  const hx = ox + hipX * s, hy = oy + hipY * s;
  const sx = ox + shX * s, sy = oy + shY * s;
  const hdx = ox + headX * s, hdy = oy + headY * s;

  // Tulow + szyja
  tctx.lineWidth = torsoW * s;
  tctx.beginPath();
  if (isProne) {
    tctx.moveTo(hx - fDir * 4 * s, hy); tctx.lineTo(sx + fDir * 2 * s, sy);
  } else {
    tctx.moveTo(hx, hy); tctx.lineTo(sx, sy);
  }
  tctx.stroke();

  tctx.lineWidth = neckW * s;
  tctx.beginPath();
  tctx.moveTo(sx, sy); tctx.lineTo(hdx, hdy);
  tctx.stroke();

  // Glowa
  const r = Math.max(1.2, (headR + headExpand) * s);
  tctx.beginPath();
  tctx.arc(hdx, hdy, r, 0, Math.PI * 2);
  tctx.fill();

  // Uda (w rdzeniu glownie gorna czesc ud i ramion)
  tctx.lineWidth = thighW * s;
  tctx.beginPath();
  tctx.moveTo(hx, hy); tctx.lineTo(ox + bKneeX * s, oy + bKneeY * s);
  tctx.moveTo(hx, hy); tctx.lineTo(ox + fKneeX * s, oy + fKneeY * s);
  tctx.stroke();

  tctx.lineWidth = armW * s;
  tctx.beginPath();
  tctx.moveTo(sx, sy); tctx.lineTo(ox + bElbX * s, oy + bElbY * s);
  tctx.moveTo(sx, sy); tctx.lineTo(ox + fElbX * s, oy + fElbY * s);
  tctx.stroke();

  if (!coreOnly) {
    tctx.lineWidth = shinW * s;
    tctx.beginPath();
    tctx.moveTo(ox + bKneeX * s, oy + bKneeY * s); tctx.lineTo(ox + bFootX * s, oy + bFootY * s);
    tctx.moveTo(ox + fKneeX * s, oy + fKneeY * s); tctx.lineTo(ox + fFootX * s, oy + fFootY * s);
    tctx.stroke();

    tctx.lineWidth = Math.max(1.5, armW * 0.85) * s;
    tctx.beginPath();
    tctx.moveTo(ox + bElbX * s, oy + bElbY * s); tctx.lineTo(ox + bWrX * s, oy + bWrY * s);
    tctx.moveTo(ox + fElbX * s, oy + fElbY * s); tctx.lineTo(ox + fWrX * s, oy + fWrY * s);
    tctx.stroke();
  }
}

export function drawLocalPlayerThermalVision(ctx, lp, alpha = 1.0) {
  if (!ctx || !lp || alpha <= 0.01) return;

  const pw = lp.w || 24;
  const rawH = (lp.staggerTimer > 0) ? 15 : (lp.isProne ? (lp.hitboxHeight || 26) : (lp.h || 70));
  const fDir = (lp.facing < 0) ? -1 : 1;
  const isProne = !!(lp.isProne || lp.staggerTimer > 0);
  const feetY = lp.y + rawH;
  const cx = lp.x + pw * 0.5;
  const centerY = lp.y + rawH * 0.45;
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
    headR = 6.8;
  } else {
    hipX = cx;
    hipY = feetY - 40 + (lp.pelvisY || 0);
    shX = hipX + Math.sin(tilt) * 20;
    shY = hipY - Math.cos(tilt) * 20;
    headX = (lp.head && typeof lp.head.x === 'number') ? lp.head.x : (hipX + Math.sin(tilt) * 32);
    headY = (lp.head && typeof lp.head.y === 'number') ? lp.head.y : (hipY - Math.cos(tilt) * 32);
    headR = 7.5;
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

  const bufCtx = getThermalBufferCtx();
  const useBuf = !!bufCtx;
  const tctx = useBuf ? bufCtx : ctx;
  const s = useBuf ? THERMAL_SCALE : 1;
  const ox = useBuf ? (THERMAL_BUF_SIZE * 0.5 - cx * s) : 0;
  const oy = useBuf ? (THERMAL_BUF_SIZE * 0.5 - centerY * s) : 0;
  const layerAlpha = useBuf ? 1.0 : alpha;

  if (useBuf) {
    tctx.clearRect(0, 0, THERMAL_BUF_SIZE, THERMAL_BUF_SIZE);
  }

  tctx.save();
  try {
    tctx.lineCap = 'round';
    tctx.lineJoin = 'round';

    // Warstwa 1: Miekka poswiata cieplna (halo White-Hot)
    tctx.globalAlpha = 0.24 * layerAlpha;
    drawWhiteHotBodyPass(
      tctx, s, ox, oy,
      hipX, hipY, shX, shY, headX, headY, headR, isProne, fDir,
      ikF.kneeX, ikF.kneeY, ikF.footX, ikF.footY, ikB.kneeX, ikB.kneeY, ikB.footX, ikB.footY,
      fElbX, fElbY, fWrX, fWrY, bElbX, bElbY, bWrX, bWrY,
      20.0, 12.5, 13.0, 11.0, 11.5, 2.8, '#ffffff', false
    );

    // Warstwa 2: Pelna bryla ciala i konczyn (jasna chlodna biel)
    tctx.globalAlpha = 0.72 * layerAlpha;
    drawWhiteHotBodyPass(
      tctx, s, ox, oy,
      hipX, hipY, shX, shY, headX, headY, headR, isProne, fDir,
      ikF.kneeX, ikF.kneeY, ikF.footX, ikF.footY, ikB.kneeX, ikB.kneeY, ikB.footX, ikB.footY,
      fElbX, fElbY, fWrX, fWrY, bElbX, bElbY, bWrX, bWrY,
      14.5, 7.0, 7.5, 5.5, 6.0, 0.0, '#e2e8f0', false
    );

    // Warstwa 3: Goracy rdzen (czysta jaskrawa biel w klatce, szyi, glowie i nasadzie konczyn)
    tctx.globalAlpha = 0.96 * layerAlpha;
    drawWhiteHotBodyPass(
      tctx, s, ox, oy,
      hipX, hipY, shX, shY, headX, headY, headR, isProne, fDir,
      ikF.kneeX, ikF.kneeY, ikF.footX, ikF.footY, ikB.kneeX, ikB.kneeY, ikB.footX, ikB.footY,
      fElbX, fElbY, fWrX, fWrY, bElbX, bElbY, bWrX, bWrY,
      9.0, 4.0, 3.8, 3.0, 3.5, -2.2, '#ffffff', true
    );

    // Brak broni — wylacznie bialy rozblysk strzalu podczas wystrzalu
    if ((lp.muzzleFlashTimer || 0) > 0) {
      const cosA = Math.cos(aimAngle);
      const sinA = Math.sin(aimAngle);
      const perpX = -sinA;
      const perpY = cosA;
      const flashStartX = ox + (fWrX + cosA * 18) * s;
      const flashStartY = oy + (fWrY + sinA * 18) * s;
      const flashTipX = ox + (fWrX + cosA * 38) * s;
      const flashTipY = oy + (fWrY + sinA * 38) * s;

      tctx.globalAlpha = 0.35 * layerAlpha;
      tctx.fillStyle = '#e2e8f0';
      tctx.beginPath();
      tctx.arc(flashStartX + cosA * 5 * s, flashStartY + sinA * 5 * s, 9 * s, 0, Math.PI * 2);
      tctx.fill();

      tctx.globalAlpha = 0.95 * layerAlpha;
      tctx.fillStyle = '#ffffff';
      tctx.beginPath();
      tctx.moveTo(flashStartX + perpX * 4.5 * s, flashStartY + perpY * 4.5 * s);
      tctx.lineTo(flashStartX - perpX * 4.5 * s, flashStartY - perpY * 4.5 * s);
      tctx.lineTo(flashTipX, flashTipY);
      tctx.closePath();
      tctx.fill();

      tctx.beginPath();
      tctx.arc(flashStartX + cosA * 3 * s, flashStartY + sinA * 3 * s, 4.5 * s, 0, Math.PI * 2);
      tctx.fill();
    }

    // Biala, miekka struga ciepla napedu (Jetpack / ZRYW / Rocket Boots)
    const isJuke = !!(lp.raptorFlight && lp.raptorFlight.jukeTimer > 0);
    const isJetActive = Boolean(
      lp.isJetpacking || lp.jetpackActive || lp.isThrusting || isJuke ||
      (lp.rocketBoots && lp.rocketBoots.dashing)
    );
    if (isJetActive) {
      const nozX = ox + (shX - fDir * 6) * s;
      const nozY = oy + (shY + 5) * s;
      const nozAngle = (Math.PI * 0.5) + (lp.raptorFlight ? (lp.raptorFlight.nozzleAngleOffset || 0) : 0);
      const dirX = Math.cos(nozAngle);
      const dirY = Math.sin(nozAngle);
      const perpX = -dirY;
      const perpY = dirX;
      const flameLen = (isJuke ? 28 : 18) * s;

      tctx.globalAlpha = 0.35 * layerAlpha;
      tctx.fillStyle = '#ffffff';
      tctx.beginPath();
      tctx.moveTo(nozX + perpX * 6.5 * s, nozY + perpY * 6.5 * s);
      tctx.lineTo(nozX - perpX * 6.5 * s, nozY - perpY * 6.5 * s);
      tctx.lineTo(nozX + dirX * flameLen, nozY + dirY * flameLen);
      tctx.closePath();
      tctx.fill();

      tctx.globalAlpha = 0.96 * layerAlpha;
      tctx.fillStyle = '#ffffff';
      tctx.beginPath();
      tctx.moveTo(nozX + perpX * 3.0 * s, nozY + perpY * 3.0 * s);
      tctx.lineTo(nozX - perpX * 3.0 * s, nozY - perpY * 3.0 * s);
      tctx.lineTo(nozX + dirX * (flameLen * 0.7), nozY + dirY * (flameLen * 0.7));
      tctx.closePath();
      tctx.fill();
    }

    tctx.globalAlpha = 1.0;
  } finally {
    tctx.restore();
  }

  if (useBuf) {
    ctx.save();
    try {
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = alpha;
      ctx.drawImage(
        _thermalBufCanvas,
        0, 0, THERMAL_BUF_SIZE, THERMAL_BUF_SIZE,
        cx - THERMAL_HALF_SPAN, centerY - THERMAL_HALF_SPAN, THERMAL_WORLD_SPAN, THERMAL_WORLD_SPAN
      );
      ctx.globalAlpha = 1.0;
    } finally {
      ctx.restore();
    }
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
    ? (isPointInsideArena2TunnelCollisionInterior(cx, torsoCy) && isPointOccludedByForegroundProps(cx, torsoCy, kitbashProps))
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
