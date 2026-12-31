// =========================================================================
// JS/KILLSTREAKS/ORBITALHUD.JS - CHIP HUD #3 I PRZYCISK MODULU ARENY 4
// Wydzielony podmodul, aby utrzymac js/killstreaks/renderer.js lekki.
// ZERO importow z js/arenas/arena4/* (korzysta z arenaSpecialBridge.js).
// ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji w draw().
// ZERO EMOJIS.
// =========================================================================

import { killstreakState } from './state.js';
import {
  isOrbitalControlActive,
  hasOrbitalCoreModule,
  getOrbitalActiveStatus,
  getOrbitalTerminalPrompt
} from './arenaSpecialBridge.js';

const _orbitalBtnBounds = { x: 0, y: 0, w: 0, h: 0 };

function setOrbitalButtonBounds(x, y, w, h) {
  _orbitalBtnBounds.x = x;
  _orbitalBtnBounds.y = y;
  _orbitalBtnBounds.w = w;
  _orbitalBtnBounds.h = h;
  killstreakState.orbitalHudButtonBounds = _orbitalBtnBounds;
}

function drawCoreModuleHexIcon(ctx, cx, cy, r, accent) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 3) * i - Math.PI / 6;
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = '#f59e0b';
  ctx.fill();
}

export function drawOrbitalArena4HudButton(ctx, W, H, isMobile, rightEdgeX, player, isArena4Active = false) {
  killstreakState.orbitalHudButtonBounds = null;
  if (!isArena4Active) return rightEdgeX;

  const readyCount = killstreakState.orbitalTurretReady || 0;
  const hasModule = !!(player && !player.isDead && hasOrbitalCoreModule(player));
  const activeStatus = getOrbitalActiveStatus(player);
  const isControlling = isOrbitalControlActive(player);
  const canActivate = hasModule || readyCount > 0;
  if (!canActivate && !isControlling) return rightEdgeX;

  const prompt = (!isControlling && player && !player.isDead) ? getOrbitalTerminalPrompt(player) : null;
  const nearTerminal = !!(prompt && prompt.near);
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const pulse = 0.58 + 0.42 * Math.sin(nowMs * (isControlling ? 0.014 : 0.0095));

  if (isMobile) {
    // Aktywna sesja dziala: kompaktowy chip wyjscia w prawym gornym rogu
    if (isControlling) {
      const btnW = 96;
      const btnH = 22;
      const btnX = rightEdgeX - btnW;
      const btnY = 5;
      const accent = '#facc15';
      setOrbitalButtonBounds(btnX, btnY, btnW, btnH);

      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(btnX, btnY, btnW, btnH, 4);
      else ctx.rect(btnX, btnY, btnW, btnH);
      ctx.fillStyle = 'rgba(54, 34, 8, 0.92)';
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.fillRect(btnX + 1, btnY + 2, 2.5, btnH - 4);

      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.78 + pulse * 0.22;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.globalAlpha = 1.0;

      ctx.font = '900 8px monospace';
      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`WYJDZ ${Math.ceil(activeStatus?.timeRemaining || 0)}s`, btnX + 8, btnY + btnH / 2 + 0.5);
      return btnX - 5;
    }

    // Poza zasiegiem terminala: przycisk dotykowy aktywacji pozostaje ukryty (czysty HUD)
    if (!nearTerminal) {
      return rightEdgeX;
    }

    // Gracz niesie Modul Dzial (lub ladunek orbitalny) i stoi w strefie wolnego terminala:
    // wyrazny, klikalny przycisk akcji na dole po srodku (z daleka od obu drazkow na 1115x515!)
    const hasSentry = !!(player && (player.carriedSentryCount || 0) > 0);
    const btnW = 192;
    const btnH = 40;
    const btnX = Math.round((W - btnW) * 0.5);
    const btnY = Math.max(40, H - (hasSentry ? 100 : 56));
    const accent = '#22d3ee';
    const termCode = prompt.planetoidCode || prompt.planetoidName || 'DZIALO';
    const mainLabel = hasModule ? 'UZYJ MODULU' : 'AKTYWUJ PANEL';

    setOrbitalButtonBounds(btnX, btnY, btnW, btnH);

    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(btnX, btnY, btnW, btnH, 7);
    else ctx.rect(btnX, btnY, btnW, btnH);
    ctx.fillStyle = 'rgba(6, 26, 38, 0.94)';
    ctx.fill();

    // Lewy pasek akcentu (bursztyn) + pulsujaca ramka (cyjan)
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(btnX + 2, btnY + 4, 3.5, btnH - 8);

    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.80 + pulse * 0.20;
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    drawCoreModuleHexIcon(ctx, btnX + 23, btnY + btnH * 0.5, 9, accent);

    ctx.font = '900 11.5px monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(mainLabel, btnX + 39, btnY + 7);

    ctx.font = 'bold 8.5px monospace';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(readyCount > 1 && !hasModule ? `${termCode} // x${readyCount}` : `${termCode} // DOTKNIJ`, btnX + 39, btnY + 23);
    return rightEdgeX;
  }

  // Desktop: prawy gorny rog HUD
  const accent = isControlling ? '#facc15' : (nearTerminal ? '#22d3ee' : (hasModule ? '#f59e0b' : '#a855f7'));
  const btnW = 204;
  const btnH = 44;
  const btnX = W - btnW - 20;
  const btnY = 14;

  if (isControlling || nearTerminal || readyCount > 0) {
    setOrbitalButtonBounds(btnX, btnY, btnW, btnH);
  }

  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(btnX, btnY, btnW, btnH, 6);
  else ctx.rect(btnX, btnY, btnW, btnH);
  ctx.fillStyle = isControlling ? 'rgba(48, 28, 8, 0.94)' : 'rgba(10, 22, 38, 0.92)';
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
    : (nearTerminal ? `#3 ${prompt.planetoidName} GOTOWE` : (hasModule ? '#3 MODUL DZIAL GOTOWY' : '#3 KONTROLA ORBITALNA'));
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
    ctx.fillText(hasModule ? '[KLAWISZ 3 / KLIK] UZYJ MODULU' : (readyCount > 1 ? `[KLAWISZ 3] PODPINAJ x${readyCount}` : '[KLAWISZ 3 / KLIK] PODPINAJ'), btnX + 12, btnY + 24);
  } else {
    ctx.fillText(readyCount > 1 && !hasModule ? `PODEJDZ DO TERMINALA x${readyCount}` : 'PODEJDZ DO TERMINALA W RDZENIU', btnX + 12, btnY + 24);
  }

  return rightEdgeX;
}
