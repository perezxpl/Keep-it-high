// =========================================================================
// JS/KILLSTREAKS/ORBITALHUD.JS - CHIP HUD #3 DLA KILLSTREAKA ARENY 4 (ORBITA)
// Wydzielony podmodul, aby utrzymac js/killstreaks/renderer.js lekki.
// ZERO importow z js/arenas/arena4/* (korzysta z arenaSpecialBridge.js).
// ZERO EMOJIS.
// =========================================================================

import { killstreakState } from './state.js';
import {
  isOrbitalControlActive,
  getOrbitalActiveStatus,
  getOrbitalTerminalPrompt
} from './arenaSpecialBridge.js';

export function drawOrbitalArena4HudButton(ctx, W, H, isMobile, rightEdgeX, player, isArena4Active = false) {
  void H;
  killstreakState.orbitalHudButtonBounds = null;
  if (!isArena4Active) return rightEdgeX;

  const readyCount = killstreakState.orbitalTurretReady || 0;
  const activeStatus = getOrbitalActiveStatus(player);
  const isControlling = isOrbitalControlActive(player);
  if (readyCount <= 0 && !isControlling) return rightEdgeX;

  const prompt = (!isControlling && player) ? getOrbitalTerminalPrompt(player) : null;
  const nearTerminal = !!(prompt && prompt.near);
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const pulse = 0.58 + 0.42 * Math.sin(nowMs * (isControlling ? 0.014 : 0.0085));
  const accent = isControlling ? '#facc15' : (nearTerminal ? '#22d3ee' : '#a855f7');

  if (isMobile) {
    const btnW = isControlling ? 94 : 92;
    const btnH = 22;
    const btnX = rightEdgeX - btnW;
    const btnY = 5;

    killstreakState.orbitalHudButtonBounds = { x: btnX, y: btnY, w: btnW, h: btnH };

    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(btnX, btnY, btnW, btnH, 4);
    else ctx.rect(btnX, btnY, btnW, btnH);
    ctx.fillStyle = isControlling ? 'rgba(54, 34, 8, 0.92)' : 'rgba(24, 16, 48, 0.90)';
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.fillRect(btnX + 1, btnY + 2, 2.5, btnH - 4);

    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.78 + pulse * 0.22;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    ctx.font = '900 8px monospace';
    ctx.fillStyle = isControlling ? '#fde68a' : '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const label = isControlling
      ? `WYJDZ ${Math.ceil(activeStatus?.timeRemaining || 0)}s`
      : (nearTerminal ? '#3 PODPINAJ' : '#3 ORBITA');
    ctx.fillText(label, btnX + 8, btnY + btnH / 2 + 0.5);

    if (readyCount > 1 && !isControlling) {
      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#facc15';
      ctx.textAlign = 'right';
      ctx.fillText(`x${readyCount}`, btnX + btnW - 4, btnY + btnH / 2 + 0.5);
    }
    return btnX - 5;
  }

  // Desktop: prawy gorny rog HUD (wzorowany na slocie #3 z Areny 1)
  const btnW = 196;
  const btnH = 44;
  const btnX = W - btnW - 20;
  const btnY = 14;

  killstreakState.orbitalHudButtonBounds = { x: btnX, y: btnY, w: btnW, h: btnH };

  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(btnX, btnY, btnW, btnH, 6);
  else ctx.rect(btnX, btnY, btnW, btnH);
  ctx.fillStyle = isControlling ? 'rgba(48, 28, 8, 0.94)' : 'rgba(20, 14, 42, 0.92)';
  ctx.fill();

  ctx.fillStyle = accent;
  ctx.fillRect(btnX + 1, btnY + 3, 3.5, btnH - 6);

  ctx.strokeStyle = accent;
  ctx.globalAlpha = isControlling ? 0.95 : (0.76 + pulse * 0.24);
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.globalAlpha = 1.0;

  ctx.font = 'bold 10.5px monospace';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const title = isControlling
    ? `#3 ${activeStatus?.weaponShort || 'ORBITA'} [${Math.ceil(activeStatus?.timeRemaining || 0)}S]`
    : (nearTerminal ? `#3 ${prompt.planetoidName} GOTOWE` : '#3 KONTROLA ORBITALNA');
  ctx.fillText(title, btnX + 12, btnY + 7);

  ctx.font = 'bold 8.5px monospace';
  ctx.fillStyle = accent;
  if (isControlling) {
    const ratio = Math.max(0, Math.min(1, (activeStatus?.timeRemaining || 0) / Math.max(1, activeStatus?.duration || 12)));
    ctx.fillText('[A/D] OBROT  [LMB] OGNIEM  [3/ESC] WYJDZ', btnX + 12, btnY + 22);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.fillRect(btnX + 12, btnY + btnH - 6, btnW - 24, 2.5);
    ctx.fillStyle = accent;
    ctx.fillRect(btnX + 12, btnY + btnH - 6, (btnW - 24) * ratio, 2.5);
  } else if (nearTerminal) {
    ctx.fillText(readyCount > 1 ? `[KLAWISZ 3] PODPINAJ x${readyCount}` : '[KLAWISZ 3 / KLIK] PODPINAJ', btnX + 12, btnY + 24);
  } else {
    ctx.fillText(readyCount > 1 ? `PODEJDZ DO TERMINALA x${readyCount}` : 'PODEJDZ DO TERMINALA W RDZENIU', btnX + 12, btnY + 24);
  }

  return rightEdgeX;
}
