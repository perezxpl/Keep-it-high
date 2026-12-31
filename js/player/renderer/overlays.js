// =========================================================================
// PLAYER/RENDERER/OVERLAYS.JS - CULLING, STANY SMIERCI, TARCZA I TRAJEKTORIA
// =========================================================================

import { CONFIG, isTouchDevice } from '../../config.js';
import { getThrowHandPosition } from '../actions.js';
import { camera } from '../../camera.js';
import { drawJuggernautDeployAura } from '../juggernaut.js';
import {
  drawTacticalFlareTrajectory,
  isFlareThrowType,
  getFlareTypeFromThrowType
} from '../../killstreaks/tacticalFlare.js';

/**
 * Sprawdza, czy postac znajduje sie poza marginesem widoku kamery (frustum culling)
 */
export function isPlayerCulledByCamera(p) {
  if (!p._isCreatorPreview && camera && typeof camera.x === 'number' && typeof camera.y === 'number') {
    const margin = 160;
    const zoom = camera.zoom || 0.6;
    const viewW = (camera.viewWidth || (window.innerWidth / zoom));
    const viewH = (camera.viewHeight || (window.innerHeight / zoom));
    const camL = camera.x - margin;
    const camR = camera.x + viewW + margin;
    const camT = camera.y - margin;
    const camB = camera.y + viewH + margin;

    const pL = p.x - 20;
    const pR = p.x + (p.w || 26) + 20;
    const pT = p.y - 45;
    const pB = p.y + (p.h || 70) + 25;

    if (pR < camL || pL > camR || pB < camT || pT > camB) {
      return true;
    }
  }
  return false;
}

/**
 * Rysuje etykiete respawnu dla cial rozpuszczonych lub rozczlonkowanych (gdy nie rysuje sie juz sylwetki).
 * Zwraca true, jesli sylwetka zostala pominieta.
 */
export function drawDissolvedOrGibbedLabel(ctx, p) {
  if (p.isDead && p.acidDeath && p.acidDeath.dissolved) {
    ctx.save();
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = '#4ade80';
    const secLeft = Math.max(1, Math.ceil(p.respawnTimer / 60));
    const txt = `ROZPUSZCZONO // RESPAWN: ${secLeft}s`;
    const tx = p.x + p.w / 2;
    const ty = (p.acidDeath.hazardY || (p.y + (p.h || 70))) - 24;
    ctx.strokeText(txt, tx, ty);
    ctx.fillText(txt, tx, ty);
    ctx.restore();
    return true;
  }

  if (p.isDead && p.isGibbed) {
    ctx.save();
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = '#ef4444';
    const txt = `RESPAWN: ${Math.ceil(p.respawnTimer / 60)}s`;
    const tx = p.x + p.w / 2;
    const ty = p.y - 14;
    ctx.strokeText(txt, tx, ty);
    ctx.fillText(txt, tx, ty);
    ctx.restore();
    return true;
  }

  return false;
}

/**
 * Rysuje nakladki statusowe nad postacia: respawn, brak amunicji, rozpuszczenie w kwasie,
 * tarcza ochronna spawnu, trajektoria rzutu oraz fala wejscia Juggernauta
 */
export function drawStatusOverlays(ctx, GROUND_Y, p, isDissolving, dissolveProgress) {
  if (p.isDead && !p.isZombie) {
    ctx.save();
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = '#ef4444';
    const txt = `RESPAWN: ${Math.ceil(p.respawnTimer / 60)}s`;
    const tx = p.x + p.w / 2;
    const ty = p.y - 14;
    ctx.strokeText(txt, tx, ty);
    ctx.fillText(txt, tx, ty);
    ctx.restore();
  } else if (p.emptyAmmoAlert > 0) {
    ctx.save();
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#050810';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = '#ef4444';
    const txt = 'BRAK AMUNICJI';
    const tx = p.x + p.w / 2;
    const ty = p.y - 16;
    ctx.strokeText(txt, tx, ty);
    ctx.fillText(txt, tx, ty);
    ctx.restore();
  }

  if (isDissolving) {
    // Błyskawiczny, lekki zielony blask (jeden prosty okrag zamiast filtrow blur)
    ctx.globalAlpha = (1 - dissolveProgress) * 0.35;
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(p.x + (p.w || 24) / 2, p.y + (p.h || 70) / 2, 24 * (1 - dissolveProgress * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }

  if (p.spawnProtectionTimer > 0 && !p.isDead) {
    const pulse = 0.48 + 0.28 * Math.sin(performance.now() * 0.015);
    const fadeOut = Math.min(1.0, p.spawnProtectionTimer / 30);
    const shieldAlpha = pulse * fadeOut;
    const cx = p.x + (p.w || 24) * 0.5;
    const cy = p.y + (p.h || 70) * 0.5;
    ctx.save();
    ctx.globalAlpha = 1.0;
    ctx.strokeStyle = `rgba(0, 240, 255, ${Math.min(1.0, shieldAlpha * 1.45)})`;
    ctx.fillStyle = `rgba(0, 240, 255, ${shieldAlpha * 0.24})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, (p.w || 24) * 0.9 + 12, (p.h || 70) * 0.55 + 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Wskaznik taktyczny OSLONA
    ctx.font = '900 9.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(0, 240, 255, ${Math.min(1.0, fadeOut * 0.95)})`;
    ctx.fillText('OS\u0141ONA', cx, p.y - 12);
    ctx.restore();
  }

  // Trajektoria celowania miotanego (Flara Sygnalizacyjna / Granat / Toporek Tomahawk)
  if (!p.orbitalControlActive && p.throwAnim && p.throwAnim.active && p.throwAnim.aiming) {
    if (isFlareThrowType(p.throwAnim.throwType)) {
      drawTacticalFlareTrajectory(
        ctx,
        p,
        p.throwAnim.targetX,
        p.throwAnim.targetY,
        p.throwAnim.power || 1.0,
        getFlareTypeFromThrowType(p.throwAnim.throwType),
        typeof getThrowHandPosition === 'function' ? getThrowHandPosition(p) : null
      );
    } else {
      drawGrenadeTrajectory(ctx, p, p.throwAnim.targetX, p.throwAnim.targetY, p.throwAnim.power || 1.0, GROUND_Y);
    }
  } else if (!p.isDead && !p.orbitalControlActive && (p.holdingFlareType === 'MORTAR_STRIKE' || p.holdingFlareType === 'GUNSHIP_SUPPORT') && !isTouchDevice) {
    drawTacticalFlareTrajectory(
      ctx,
      p,
      p.aimX,
      p.aimY,
      1.0,
      p.holdingFlareType,
      typeof getThrowHandPosition === 'function' ? getThrowHandPosition(p) : null
    );
  }

  // Fala wejscia pancerza Juggernaut [KOLOS]
  drawJuggernautDeployAura(ctx, p);
}

/**
 * Rysuje w czasie rzeczywistym trajektorie balistyczna rzutu granatem lub toporkiem
 */
export function drawGrenadeTrajectory(ctx, p, targetX, targetY, power = 1.0, groundY = 500) {
  if (!p) return;
  const isAxeThrow = (p.throwAnim?.throwType === 'TOMAHAWK');
  const isMolotovThrow = (p.throwAnim?.throwType === 'MOLOTOV');
  const pFacing = p.facing || 1;
  const handPos = (typeof getThrowHandPosition === 'function') ? getThrowHandPosition(p) : null;
  const startX = handPos ? handPos.x : (p.x + (p.w || 24) / 2 + pFacing * 14);
  const startY = handPos ? handPos.y : (p.y + (p.h || 70) * 0.42);

  const aimX = (typeof targetX === 'number' && !isNaN(targetX)) ? targetX : (startX + pFacing * 200);
  const aimY = (typeof targetY === 'number' && !isNaN(targetY)) ? targetY : (startY - 0.2 * 200);
  const angle = Math.atan2(aimY - startY, aimX - startX);

  const pwr = (typeof power === 'number' && power > 0) ? Math.min(1.5, Math.max(0.4, power * 1.3)) : 1.0;
  const speedMult = pwr;
  const initialSpeed = isAxeThrow ? (19.5 * speedMult) : ((960 / 60) * speedMult);
  const gVx = Math.cos(angle) * initialSpeed + (p.vx || 0) * 0.35;
  const gVy = Math.sin(angle) * initialSpeed + (p.vy || 0) * 0.25 - (isAxeThrow ? 2.4 : (3.2 * Math.min(1.2, speedMult)));
  const grav = (CONFIG.GRAVITY || 0.38) * (isAxeThrow ? 0.82 : 0.95);

  ctx.save();
  const numDots = 14;
  const zoom = (camera && typeof camera.zoom === 'number' && camera.zoom > 0) ? camera.zoom : 1.0;

  // Taktyczny licznik zapalnika czasowego podczas celowania granatem (Cooking the grenade)
  if (p.throwAnim && p.throwAnim.active && p.throwAnim.aiming) {
    ctx.save();
    ctx.font = '900 11px monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#050810';
    ctx.lineWidth = 2.5;

    if (isAxeThrow) {
      const txt = '[RZUT TOPOREK]';
      ctx.fillStyle = '#fb923c';
      ctx.strokeText(txt, startX, startY - 26);
      ctx.fillText(txt, startX, startY - 26);
    } else if (isMolotovThrow) {
      const txt = '[KOKTAJL MO\u0141OTOWA]';
      ctx.fillStyle = '#f97316';
      ctx.strokeText(txt, startX, startY - 26);
      ctx.fillText(txt, startX, startY - 26);
    } else {
      const cookTimer = p.throwAnim.cookTimer || 0;
      const maxFuse = (p.throwAnim.maxFuse > 0 && p.throwAnim.maxFuse < 10000) ? p.throwAnim.maxFuse : 150;
      const remainingSec = Math.max(0, (maxFuse - cookTimer) / 60);
      const remainingFrac = remainingSec / Math.max(0.01, maxFuse / 60);
      const timeStr = remainingSec.toFixed(1) + 's';
      const timeCol = (remainingFrac <= 0.30) ? '#ef4444' : (remainingFrac <= 0.60 ? '#eab308' : '#00e5ff');
      const txt = '[ZAPALNIK: ' + timeStr + ']';
      ctx.fillStyle = timeCol;
      ctx.strokeText(txt, startX, startY - 26);
      ctx.fillText(txt, startX, startY - 26);
    }
    ctx.restore();
  }

  for (let step = 1; step <= numDots; step++) {
    const tFrames = step * 3.5;
    const wx = startX + gVx * tFrames;
    const wy = startY + gVy * tFrames + 0.5 * grav * tFrames * tFrames;

    const alpha = Math.max(0.18, 0.85 - (step / numDots) * 0.65);
    const screenRadius = Math.max(2.2, 4.2 - step * 0.16);
    const worldRadius = screenRadius / zoom;

    if (isAxeThrow) {
      ctx.fillStyle = `rgba(251, 146, 60, ${alpha})`;
    } else if (isMolotovThrow) {
      ctx.fillStyle = `rgba(249, 115, 22, ${alpha})`;
    } else {
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    }
    ctx.beginPath();
    ctx.arc(wx, wy, worldRadius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
