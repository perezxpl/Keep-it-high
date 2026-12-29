// =============================================================================
// JS/KILLSTREAKS/RENDERER.JS - RENDEROWANIE EFEKTÓW SERII ZABÓJSTW I WIDGETU HUD
// Czysty styl Modern Military (ZERO EMOJIS, wektorowe ramki taktyczne i wskaźniki)
// =============================================================================

import { killstreakState, getKillstreakDef, getEquippedKillstreakDefs, getNextKillstreakGoal } from './state.js';
import { isKillstreakActive, isArena1ActiveForKillstreaks, isArena4ActiveForKillstreaks } from './logic.js';
import { isTouchDevice } from '../config.js';
import { W as stateW, H as stateH } from '../world/state.js';
import { camera as globalCamera, worldToScreen } from '../camera.js';
import { drawCarePackages } from './carePackage.js';
import {
  drawMortarStrikes,
  drawAttackDrones,
  activeAttackDrones
} from './supportStrikes.js';
import { drawTacticalFlaresWorld } from './tacticalFlare.js';
import {
  drawSentryGuns,
  drawSentryPlacementPreview,
  evaluateSentryPlacementAtPlayer,
  activeSentryGuns
} from './sentryGun.js';
import { drawForegroundShipDrones } from './droneTransports.js';
import { isGamepadPrimaryInput } from '../input/gamepad.js';
import { getArena1VtolGunshipStatus } from '../arenas/arena1/airshipCombat.js';
import { drawOrbitalArena4HudButton } from './orbitalHud.js';

export function drawKillstreakVectorIcon(ctx, streakId, cx, cy, radius = 8, color = '#00e5ff') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.1, radius * 0.16);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (streakId === 'UAV') {
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-radius, 0); ctx.lineTo(-radius * 0.45, 0);
    ctx.moveTo(radius * 0.45, 0); ctx.lineTo(radius, 0);
    ctx.moveTo(0, -radius); ctx.lineTo(0, -radius * 0.45);
    ctx.moveTo(0, radius * 0.45); ctx.lineTo(0, radius);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (streakId === 'CARE_PACKAGE') {
    ctx.beginPath();
    ctx.arc(0, -radius * 0.2, radius * 0.78, Math.PI, 0);
    ctx.stroke();
    ctx.lineWidth = Math.max(0.9, radius * 0.11);
    ctx.beginPath();
    ctx.moveTo(-radius * 0.72, -radius * 0.2); ctx.lineTo(-radius * 0.35, radius * 0.28);
    ctx.moveTo(radius * 0.72, -radius * 0.2); ctx.lineTo(radius * 0.35, radius * 0.28);
    ctx.stroke();
    ctx.fillRect(-radius * 0.42, radius * 0.28, radius * 0.84, radius * 0.56);
  } else if (streakId === 'MORTAR_STRIKE') {
    ctx.beginPath();
    ctx.moveTo(0, radius * 0.55);
    ctx.lineTo(-radius * 0.36, -radius * 0.05);
    ctx.lineTo(-radius * 0.36, -radius * 0.78);
    ctx.lineTo(radius * 0.36, -radius * 0.78);
    ctx.lineTo(radius * 0.36, -radius * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, radius * 0.72, radius * 0.68, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (streakId === 'SENTRY_GUN') {
    ctx.beginPath();
    ctx.moveTo(-radius * 0.65, radius * 0.78);
    ctx.lineTo(0, radius * 0.12);
    ctx.lineTo(radius * 0.65, radius * 0.78);
    ctx.stroke();
    ctx.fillRect(-radius * 0.42, -radius * 0.48, radius * 0.68, radius * 0.52);
    ctx.fillRect(radius * 0.24, -radius * 0.34, radius * 0.68, radius * 0.22);
  } else if (streakId === 'ATTACK_DRONE') {
    ctx.fillRect(-radius * 0.88, -radius * 0.42, radius * 0.48, radius * 0.18);
    ctx.fillRect(radius * 0.40, -radius * 0.42, radius * 0.48, radius * 0.18);
    ctx.beginPath();
    ctx.moveTo(-radius * 0.64, -radius * 0.24);
    ctx.lineTo(0, -radius * 0.02);
    ctx.lineTo(radius * 0.64, -radius * 0.24);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, radius * 0.06, radius * 0.42, radius * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, radius * 0.56, radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (streakId === 'VTOL_GUNSHIP') {
    // Sylwetka VTOL 2.5D + lufa dzialka pokladowego (ZERO EMOJIS)
    ctx.beginPath();
    ctx.arc(-radius * 0.62, -radius * 0.25, radius * 0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(radius * 0.62, -radius * 0.25, radius * 0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillRect(-radius * 0.72, -radius * 0.14, radius * 1.44, radius * 0.28);
    ctx.fillRect(-radius * 0.24, -radius * 0.36, radius * 0.48, radius * 0.68);
    ctx.fillRect(-radius * 0.08, radius * 0.32, radius * 0.16, radius * 0.56);
  } else if (streakId === 'JUGGERNAUT') {
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.85);
    ctx.lineTo(radius * 0.72, -radius * 0.48);
    ctx.lineTo(radius * 0.58, radius * 0.42);
    ctx.lineTo(0, radius * 0.88);
    ctx.lineTo(-radius * 0.58, radius * 0.42);
    ctx.lineTo(-radius * 0.72, -radius * 0.48);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-radius * 0.32, -radius * 0.14);
    ctx.lineTo(radius * 0.32, -radius * 0.14);
    ctx.lineTo(0, radius * 0.36);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.75);
    ctx.lineTo(radius * 0.75, 0);
    ctx.lineTo(0, radius * 0.75);
    ctx.lineTo(-radius * 0.75, 0);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function collectActiveTimedStreaks(player) {
  const list = [];
  if (isKillstreakActive('UAV')) {
    const uavStreak = killstreakState.activeStreaks.find(s => s.id === 'UAV');
    if (uavStreak && uavStreak.timeRemaining > 0) {
      list.push({
        id: 'UAV',
        short: 'UAV',
        timeRemaining: uavStreak.timeRemaining,
        duration: uavStreak.duration || 20,
        color: '#00e5ff'
      });
    }
  }
  if (Array.isArray(activeAttackDrones)) {
    const pDrone = activeAttackDrones.find(d => d && d.owner === player && !d.leaving && d.life > 0);
    if (pDrone) {
      list.push({
        id: 'ATTACK_DRONE',
        short: 'DRON',
        timeRemaining: pDrone.life,
        duration: pDrone.totalLife || 25,
        color: '#10b981'
      });
    }
  }
  if (Array.isArray(activeSentryGuns)) {
    const pSentry = activeSentryGuns.find(s => s && s.owner === player && s.state === 'ACTIVE' && s.life > 0);
    if (pSentry) {
      list.push({
        id: 'SENTRY_GUN',
        short: 'SENTRY',
        timeRemaining: pSentry.life,
        duration: pSentry.totalLife || 30,
        color: '#38bdf8'
      });
    }
  }
  if (isArena1ActiveForKillstreaks()) {
    const vtolStatus = getArena1VtolGunshipStatus(player);
    if (vtolStatus && vtolStatus.active && vtolStatus.timeRemaining > 0) {
      list.push({
        id: 'VTOL_GUNSHIP',
        short: 'VTOL',
        timeRemaining: vtolStatus.timeRemaining,
        duration: vtolStatus.duration || 30,
        color: '#14b8a6'
      });
    }
  }
  return list;
}

function getScreenSize(canvas) {
  let sw = (typeof stateW === 'number' && stateW > 0) ? stateW : 0;
  let sh = (typeof stateH === 'number' && stateH > 0) ? stateH : 0;
  if (!sw && typeof window !== 'undefined') sw = window.innerWidth;
  if (!sh && typeof window !== 'undefined') sh = window.innerHeight;
  if (!sw && canvas?.clientWidth) sw = canvas.clientWidth;
  if (!sh && canvas?.clientHeight) sh = canvas.clientHeight;
  if (!sw) sw = 800;
  if (!sh) sh = 600;
  return { W: sw, H: sh };
}

/**
 * Renderuje efekty killstreaków w świecie gry (np. taktyczne ramki radaru UAV, flary sygnalizacyjne)
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} camera - { x, y, zoom }
 * @param {Array} combatants - lista aktywnych uczestników (gracz, boty, zdalny gracz)
 * @param {object} player - lokalny gracz
 */
export function drawKillstreakWorld(ctx, camera, combatants, player) {
  const cam = camera || globalCamera || { x: 0, y: 0, zoom: 1 };
  const zoom = cam.zoom || 1;
  const { W, H } = getScreenSize(ctx?.canvas);

  // 1. OBIEKTY FIZYCZNE W ŚWIECIE GRY (Skrzynie zrzutowe, naloty artyleryjskie, drony, flary)
  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-cam.x, -cam.y);

  drawCarePackages(ctx, cam, player);
  drawMortarStrikes(ctx, cam);
  drawAttackDrones(ctx, cam);
  drawSentryGuns(ctx, cam);
  drawSentryPlacementPreview(ctx, player);
  drawForegroundShipDrones(ctx);
  drawTacticalFlaresWorld(ctx, cam);

  ctx.restore();

  if (!player || player.isDead) return;

  // 2. OBSŁUGA AKTYWNEGO RADARU UAV (Nakładki ekranowe)
  if (isKillstreakActive('UAV')) {
    ctx.save();

    // A. Efekt sonaru / siatki skanera taktycznego
    const scanPhase = killstreakState.uavScanPhase || 0;
    const scanY = (Math.sin(scanPhase) * 0.5 + 0.5) * H;

    // Pozioma linia skanowania radaru
    const grad = ctx.createLinearGradient(0, scanY - 30, 0, scanY + 30);
    grad.addColorStop(0, 'rgba(0, 229, 255, 0)');
    grad.addColorStop(0.5, 'rgba(0, 229, 255, 0.09)');
    grad.addColorStop(1, 'rgba(0, 229, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, scanY - 30, W, 60);

    ctx.strokeStyle = 'rgba(0, 229, 255, 0.28)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(0, scanY);
    ctx.lineTo(W, scanY);
    ctx.stroke();

    // B. Namierzanie i obrysowywanie każdego żywego wroga
    const list = Array.isArray(combatants) ? combatants : [];
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c || c === player || c.isDead || c.active === false) continue;

      // Sprawdzenie relacji drużynowej (oznaczamy wyłącznie wrogów)
      const isAlly = (!c.isZombie && c.team && player.team && c.team === player.team);
      if (isAlly) continue;

      const ew = (c.w || 32) * zoom;
      const eh = (c.h || 58) * zoom;
      const spos = worldToScreen(c.x, c.y, cam);
      const sx = spos.x;
      const sy = spos.y;

      const distPx = Math.hypot(c.x - player.x, c.y - player.y);
      const distM = Math.max(1, Math.round(distPx / 40));

      const margin = 40;
      const isOnScreen = (sx + ew >= -margin && sx <= W + margin && sy + eh >= -margin && sy <= H + margin);

      if (isOnScreen) {
        // --- CEL NA EKRANIE: Taktyczne narożniki [BRACKETS] i etykieta odległości ---
        const pad = 6;
        const bx = sx - pad;
        const by = sy - pad;
        const bw = ew + pad * 2;
        const bh = eh + pad * 2;
        const arm = Math.min(10, Math.floor(bw * 0.28));

        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'square';

        // 4 narożniki taktycznego celownika
        ctx.beginPath();
        // Lewy górny
        ctx.moveTo(bx, by + arm); ctx.lineTo(bx, by); ctx.lineTo(bx + arm, by);
        // Prawy górny
        ctx.moveTo(bx + bw - arm, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + arm);
        // Lewy dolny
        ctx.moveTo(bx, by + bh - arm); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + arm, by + bh);
        // Prawy dolny
        ctx.moveTo(bx + bw - arm, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by + bh - arm);
        ctx.stroke();

        // Etykieta namierzonego wroga nad głową
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = '#f43f5e';
        ctx.fillText(`[CEL // ${distM}m]`, bx + bw / 2, by - 3);

        // Subtelna kropka w centrum masy
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(bx + bw / 2, by + bh / 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // --- CEL POZA EKRANEM: Wskaźnik krawędziowy (Edge Pointer) ---
        const cx = W / 2;
        const cy = H / 2;
        const centerWorldX = c.x + (c.w || 32) / 2;
        const centerWorldY = c.y + (c.h || 58) / 2;
        const centerPos = worldToScreen(centerWorldX, centerWorldY, cam);
        const dx = centerPos.x - cx;
        const dy = centerPos.y - cy;

        if (dx !== 0 || dy !== 0) {
          const angle = Math.atan2(dy, dx);
          const edgeMargin = 45;
          const minX = edgeMargin;
          const maxX = W - edgeMargin;
          const minY = edgeMargin;
          const maxY = H - edgeMargin;

          let t = Infinity;
          if (dx > 0) t = Math.min(t, (maxX - cx) / dx);
          else if (dx < 0) t = Math.min(t, (minX - cx) / dx);

          if (dy > 0) t = Math.min(t, (maxY - cy) / dy);
          else if (dy < 0) t = Math.min(t, (minY - cy) / dy);

          const ix = Math.max(minX, Math.min(maxX, cx + dx * t));
          const iy = Math.max(minY, Math.min(maxY, cy + dy * t));

          ctx.save();
          ctx.translate(ix, iy);

          // Rysowanie strzałki namiaru obróconej w stronę celu
          ctx.save();
          ctx.rotate(angle);
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath();
          ctx.moveTo(11, 0);
          ctx.lineTo(-7, -6);
          ctx.lineTo(-4, 0);
          ctx.lineTo(-7, 6);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          // Tekst z odległością w metrach
          ctx.font = 'bold 9px monospace';
          ctx.fillStyle = '#f43f5e';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const tagOffsetY = (iy > H - 60) ? -16 : 16;
          ctx.fillText(`[${distM}m]`, 0, tagOffsetY);

          ctx.restore();
        }
      }
    }

    ctx.restore();
  }
}

function drawKillstreakNotificationBanner(ctx, W, H, isMobile, uiAnim) {
  if (!killstreakState.recentNotification || !(killstreakState.notificationTimer > 0)) return;
  const notif = killstreakState.recentNotification;
  const rawFade = Math.min(1.0, killstreakState.notificationTimer * 1.6);
  const enterT = Math.max(0, Math.min(1, (uiAnim && typeof uiAnim.notifEnter === 'number') ? uiAnim.notifEnter : 1));
  const easeOut = 1 - Math.pow(1 - enterT, 3);
  const slideY = (1 - easeOut) * (isMobile ? -8 : -12);
  const alpha = rawFade * Math.min(1, easeOut * 1.15);
  const accent = notif.color || '#00e5ff';
  const totalDur = Math.max(0.5, notif.duration || 3.5);
  const timeFrac = Math.max(0, Math.min(1, killstreakState.notificationTimer / totalDur));

  ctx.save();
  ctx.globalAlpha = alpha;

  if (isMobile) {
    const bannerH = 18;
    const bannerW = Math.min(238, W - 40);
    const bannerX = Math.round((W - bannerW) / 2);
    const bannerY = 36 + slideY;

    ctx.fillStyle = 'rgba(10, 15, 26, 0.80)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bannerX, bannerY, bannerW, bannerH, 3);
    else ctx.rect(bannerX, bannerY, bannerW, bannerH);
    ctx.fill();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.fillRect(bannerX + 1, bannerY + 2, 2.5, bannerH - 4);
    ctx.fillRect(bannerX + 4, bannerY + bannerH - 2, (bannerW - 8) * timeFrac, 1.3);

    ctx.font = 'bold 8px monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${notif.title || 'WSPARCIE'}: ${notif.text || ''}`, bannerX + bannerW / 2 + 2, bannerY + bannerH / 2 - 0.5);
  } else {
    const bannerW = Math.min(350, W - 32);
    const bannerH = 42;
    const bannerX = Math.round((W - bannerW) / 2);
    const bannerY = 58 + slideY;

    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bannerX, bannerY, bannerW, bannerH, 5);
    else ctx.rect(bannerX, bannerY, bannerW, bannerH);
    ctx.fillStyle = 'rgba(10, 15, 26, 0.94)';
    ctx.fill();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Lewy pasek akcentu + dolny wskaźnik wygasania
    ctx.fillStyle = accent;
    ctx.fillRect(bannerX + 1.5, bannerY + 3, 3.5, bannerH - 6);
    ctx.fillRect(bannerX + 6, bannerY + bannerH - 3.2, (bannerW - 12) * timeFrac, 1.8);

    const textOffsetX = notif.streakId ? 10 : 0;
    if (notif.streakId) {
      drawKillstreakVectorIcon(ctx, notif.streakId, bannerX + 20, bannerY + bannerH / 2 - 1, 8.5, accent);
    }

    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(notif.title || 'WSPARCIE BOJOWE', bannerX + bannerW / 2 + textOffsetX, bannerY + 6);

    ctx.font = 'bold 9.5px monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(notif.text || '', bannerX + bannerW / 2 + textOffsetX, bannerY + 21);
  }

  ctx.restore();
}

/**
 * Renderuje kompaktowy, wojskowy widget serii zabójstw na interfejsie HUD
 * @param {CanvasRenderingContext2D} ctx
 * @param {HTMLCanvasElement} canvas
 * @param {object} player
 */
function drawVtolArena1HudButton(ctx, W, H, isMobile, rightEdgeX, player) {
  killstreakState.vtolHudButtonBounds = null;
  if (!isArena1ActiveForKillstreaks()) return rightEdgeX;

  const readyCount = killstreakState.vtolGunshipReady || 0;
  const vtolStatus = getArena1VtolGunshipStatus(player);
  const isActive = !!(vtolStatus && vtolStatus.active && vtolStatus.timeRemaining > 0);
  const isHoldingVtolFlare = !!(player && !player.isDead && player.holdingFlareType === 'GUNSHIP_SUPPORT');
  if (readyCount <= 0 && !isActive && !isHoldingVtolFlare) return rightEdgeX;

  const nowMs = performance.now();
  const pulse = 0.58 + 0.42 * Math.sin(nowMs * (isHoldingVtolFlare ? 0.015 : 0.0085));
  const accent = isHoldingVtolFlare ? '#f59e0b' : '#14b8a6';

  if (isMobile) {
    // Na mobile pokazujemy chip #3 DZIALKO obok prawego gornego widgetu
    // Gdy trwa 30s i brak gotowego zapasowego ladunku, pigułka VTOL 24s z activeTimers juz jest widoczna
    if (readyCount <= 0 && !isHoldingVtolFlare) return rightEdgeX;
    const btnW = 90;
    const btnH = 22;
    const btnX = rightEdgeX - btnW;
    const btnY = 5;

    killstreakState.vtolHudButtonBounds = { x: btnX, y: btnY, w: btnW, h: btnH };

    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(btnX, btnY, btnW, btnH, 4);
    else ctx.rect(btnX, btnY, btnW, btnH);
    ctx.fillStyle = isHoldingVtolFlare ? 'rgba(54, 34, 8, 0.92)' : 'rgba(8, 44, 42, 0.88)';
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.fillRect(btnX + 1, btnY + 2, 2.5, btnH - 4);

    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.78 + pulse * 0.22;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    drawKillstreakVectorIcon(ctx, 'VTOL_GUNSHIP', btnX + 13, btnY + btnH / 2, 5.2, accent);
    ctx.font = '900 8px monospace';
    ctx.fillStyle = isHoldingVtolFlare ? '#fde68a' : '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(isHoldingVtolFlare ? 'FLARA #3' : '#3 DZIALKO', btnX + 22, btnY + btnH / 2 + 0.5);

    if (readyCount > 1 && !isHoldingVtolFlare) {
      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#facc15';
      ctx.textAlign = 'right';
      ctx.fillText(`x${readyCount}`, btnX + btnW - 4, btnY + btnH / 2 + 0.5);
    }
    return btnX - 5;
  }

  // Desktop: prawy gorny rog HUD w stylu karty #2 NALOT
  const btnW = 166;
  const btnH = 42;
  const btnX = W - btnW - 20;
  const btnY = 14;

  if (readyCount > 0 || isHoldingVtolFlare) {
    killstreakState.vtolHudButtonBounds = { x: btnX, y: btnY, w: btnW, h: btnH };
  }

  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(btnX, btnY, btnW, btnH, 6);
  else ctx.rect(btnX, btnY, btnW, btnH);
  ctx.fillStyle = isHoldingVtolFlare ? 'rgba(54, 34, 8, 0.94)' : 'rgba(8, 44, 42, 0.92)';
  ctx.fill();

  ctx.fillStyle = accent;
  ctx.fillRect(btnX + 1, btnY + 3, 3.5, btnH - 6);

  ctx.strokeStyle = accent;
  ctx.globalAlpha = isActive ? 0.92 : (0.76 + pulse * 0.24);
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.globalAlpha = 1.0;

  drawKillstreakVectorIcon(ctx, 'VTOL_GUNSHIP', btnX + 21, btnY + btnH / 2, 9.2, accent);

  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('#3 DZIALKO', btnX + 39, btnY + 7);

  ctx.font = 'bold 8.5px monospace';
  ctx.fillStyle = accent;
  if (isHoldingVtolFlare) {
    ctx.fillText('[RZUC FLARE / ANULUJ]', btnX + 39, btnY + 23);
  } else if (isActive) {
    const tLeft = Math.ceil(vtolStatus.timeRemaining);
    const ratio = Math.max(0, Math.min(1, vtolStatus.timeRemaining / Math.max(1, vtolStatus.duration)));
    ctx.fillText(`VTOL ${tLeft}s`, btnX + 39, btnY + 23);
    ctx.fillStyle = 'rgba(20, 184, 166, 0.28)';
    ctx.fillRect(btnX + 39, btnY + btnH - 6, btnW - 48, 2.5);
    ctx.fillStyle = accent;
    ctx.fillRect(btnX + 39, btnY + btnH - 6, (btnW - 48) * ratio, 2.5);
  } else {
    ctx.fillText(readyCount > 1 ? `[KLAWISZ 3] x${readyCount}` : '[KLAWISZ 3 / KLIK]', btnX + 39, btnY + 23);
  }

  return rightEdgeX;
}

function drawSentryPlacementHudButton(ctx, W, H, isMobile, player) {
  if (!player || player.isDead || !(player.carriedSentryCount > 0)) {
    killstreakState.sentryPlaceHudButtonBounds = null;
    return;
  }
  const count = player.carriedSentryCount || 0;
  const evalRes = evaluateSentryPlacementAtPlayer(player);
  const canPlace = !!evalRes.canPlace;
  const btnW = isMobile ? 148 : 186;
  const btnH = isMobile ? 34 : 40;
  const btnX = Math.round((W - btnW) * 0.5);
  const btnY = H - (isMobile ? 50 : 62);
  const accent = canPlace ? '#22d3ee' : '#f59e0b';
  const countSuffix = count > 1 ? ` x${count}` : '';
  const text = isMobile
    ? `${canPlace ? 'POSTAW SENTRY' : 'STAN NA ZIEMI'}${countSuffix}`
    : `${canPlace ? '[B] POSTAW SENTRY' : '[B] STAN NA ZIEMI'}${countSuffix}`;

  killstreakState.sentryPlaceHudButtonBounds = { x: btnX, y: btnY, w: btnW, h: btnH };

  ctx.save();
  try {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(btnX, btnY, btnW, btnH, isMobile ? 6 : 7);
    else ctx.rect(btnX, btnY, btnW, btnH);
    ctx.fillStyle = canPlace ? 'rgba(8, 32, 48, 0.92)' : 'rgba(36, 22, 10, 0.90)';
    ctx.fill();

    ctx.strokeStyle = accent;
    ctx.lineWidth = canPlace ? 1.8 : 1.4;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.fillRect(btnX + 2, btnY + 4, 3, btnH - 8);

    drawKillstreakVectorIcon(ctx, 'SENTRY_GUN', btnX + 19, btnY + btnH * 0.5, isMobile ? 7.2 : 8.5, accent);

    ctx.font = `bold ${isMobile ? 10 : 11}px monospace`;
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, btnX + 33, btnY + btnH * 0.5 + 0.5);
  } finally {
    ctx.restore();
  }
}

export function drawKillstreakHUD(ctx, canvas, player) {
  if (typeof window !== 'undefined' && window.isMenuShowcase) return;
  if (!player) return;

  const { W, H } = getScreenSize(canvas);
  const isMobile = !!(
    isTouchDevice ||
    (typeof window !== 'undefined' && (window.innerWidth <= 850 || ('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0)))
  );

  ctx.save();
  killstreakState.vtolHudButtonBounds = null;
  killstreakState.orbitalHudButtonBounds = null;

  const hasReadyStreak = (killstreakState.availableStreaks && killstreakState.availableStreaks.length > 0);
  const readyStreakId = hasReadyStreak ? killstreakState.availableStreaks[0] : null;
  const readyDef = readyStreakId ? getKillstreakDef(readyStreakId) : null;
  const uiAnim = killstreakState.uiAnim || {};
  const activeTimers = collectActiveTimedStreaks(player);
  const isHoldingMortarFlare = !!(readyStreakId === 'MORTAR_STRIKE' && player && !player.isDead && player.holdingFlareType === 'MORTAR_STRIKE');

  // -------------------------------------------------------------------------
  // SMART-HIDE NA EKRANACH MOBILNYCH:
  // Jeśli gracz nie posiada odblokowanego wsparcia (0/3, 1/3, 2/3 fragów),
  // widget w prawym górnym rogu jest CAŁKOWICIE UKRYTY (uwalnia 100% pola gry).
  // Pojawia się WYŁĄCZNIE wtedy, gdy nagroda jest gotowa do kliknięcia (READY TAP)
  // wraz ze stosikiem kolejnych zakolejkowanych nagród poniżej.
  // -------------------------------------------------------------------------
  if (isMobile && !hasReadyStreak) {
    killstreakState.hudButtonBounds = null;

    let pillXCursor = W - 36;
    pillXCursor = drawVtolArena1HudButton(ctx, W, H, true, pillXCursor, player);
    pillXCursor = drawOrbitalArena4HudButton(ctx, W, H, true, pillXCursor, player, isArena4ActiveForKillstreaks());

    // Kompaktowe pigułki aktywnych systemów wsparcia obok przycisku pauzy
    for (let tIdx = 0; tIdx < activeTimers.length; tIdx++) {
      const tItem = activeTimers[tIdx];
      const timeLeft = Math.ceil(Math.max(0, tItem.timeRemaining));
      const ratio = Math.max(0, Math.min(1, tItem.timeRemaining / Math.max(1, tItem.duration)));
      const badgeW = 68;
      const badgeH = 16;
      const badgeX = pillXCursor - badgeW;
      const badgeY = 6;
      pillXCursor = badgeX - 5;

      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 3);
      else ctx.rect(badgeX, badgeY, badgeW, badgeH);
      ctx.fillStyle = 'rgba(6, 20, 34, 0.72)';
      ctx.fill();

      ctx.strokeStyle = tItem.color;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      ctx.fillStyle = tItem.color;
      ctx.fillRect(badgeX + 2, badgeY + badgeH - 2.5, (badgeW - 4) * ratio, 1.5);

      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = tItem.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${tItem.short} ${timeLeft}s`, badgeX + badgeW / 2, badgeY + 7);
    }

    drawKillstreakNotificationBanner(ctx, W, H, true, uiAnim);
    drawSentryPlacementHudButton(ctx, W, H, true, player);
    ctx.restore();
    return;
  }

  // Wymiary i ergonomiczna pozycja głównego widgetu:
  // Na telefonie: kompaktowy, pulsujący chip obok pauzy (y = 5px, h = 22px)
  // Na PC: w prawym dolnym rogu ze stosem zakolejkowanych kart nad nim
  const widgetW = isMobile ? 86 : 176;
  const widgetH = isMobile ? 22 : 52;
  const posX = isMobile ? (W - widgetW - 36) : (W - widgetW - 20);
  const posY = isMobile ? 5 : (H - widgetH - 22);

  // Zapis granic klikalnego obszaru dla obsługi kliknięcia myszą lub dotyku (współrzędne CSS)
  killstreakState.hudButtonBounds = {
    x: posX,
    y: posY,
    w: widgetW,
    h: widgetH
  };

  let vtolLeftCursor = drawVtolArena1HudButton(ctx, W, H, isMobile, isMobile ? (posX - 5) : W, player);
  vtolLeftCursor = drawOrbitalArena4HudButton(ctx, W, H, isMobile, isMobile ? vtolLeftCursor : W, player, isArena4ActiveForKillstreaks());
  const nowMs = performance.now();
  const unlockPop = Math.max(0, uiAnim.unlockPop || 0);
  const killBump = Math.max(0, uiAnim.killBump || 0);
  const activateFlash = Math.max(0, uiAnim.activateFlash || 0);
  const popScale = hasReadyStreak
    ? (1 + Math.sin(unlockPop * Math.PI) * 0.13 - activateFlash * 0.05)
    : (1 + Math.sin(killBump * Math.PI) * 0.07);

  ctx.save();
  const cx = posX + widgetW / 2;
  const cy = posY + widgetH / 2;
  ctx.translate(cx, cy);
  ctx.scale(popScale, popScale);
  ctx.translate(-cx, -cy);

  const primaryAccent = isHoldingMortarFlare ? '#ef4444' : (readyDef?.accent || '#00e5ff');
  const primaryBgTint = isHoldingMortarFlare
    ? 'rgba(60, 12, 18, 0.94)'
    : (readyDef?.bgTint || 'rgba(8, 36, 56, 0.92)');

  // 1. TŁO WIDGETU (Modern Military Dark Glass)
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(posX, posY, widgetW, widgetH, isMobile ? 4 : 6);
  else ctx.rect(posX, posY, widgetW, widgetH);

  if (hasReadyStreak) {
    ctx.fillStyle = isMobile ? 'rgba(6, 24, 38, 0.84)' : primaryBgTint;
  } else {
    ctx.fillStyle = 'rgba(10, 18, 32, 0.90)';
  }
  ctx.fill();

  // Pasek akcentowy po lewej stronie głównej karty + diagonalny błysk przy odblokowaniu
  if (hasReadyStreak) {
    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(posX, posY, widgetW, widgetH, isMobile ? 4 : 6);
    else ctx.rect(posX, posY, widgetW, widgetH);
    ctx.clip();

    ctx.fillStyle = primaryAccent;
    ctx.fillRect(posX, posY, isMobile ? 3 : 4, widgetH);

    const shimmerPos = uiAnim.shimmerPos;
    if (typeof shimmerPos === 'number' && shimmerPos >= -0.35 && shimmerPos <= 1.35) {
      const sx = posX + shimmerPos * widgetW;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.moveTo(sx - 12, posY + widgetH);
      ctx.lineTo(sx + 6, posY);
      ctx.lineTo(sx + 22, posY);
      ctx.lineTo(sx + 4, posY + widgetH);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. RAMKA WIDGETU
  const pulse = 0.55 + 0.45 * Math.sin(nowMs * (isHoldingMortarFlare ? 0.015 : 0.008));
  if (hasReadyStreak) {
    ctx.strokeStyle = primaryAccent;
    ctx.globalAlpha = isMobile ? (0.78 + pulse * 0.22) : (0.82 + pulse * 0.18);
    ctx.lineWidth = isMobile ? 1.3 : 1.9;
  } else if (killBump > 0) {
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 1.6;
  } else {
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
    ctx.lineWidth = 1.2;
  }
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(posX, posY, widgetW, widgetH, isMobile ? 4 : 6);
  else ctx.rect(posX, posY, widgetW, widgetH);
  ctx.stroke();
  ctx.globalAlpha = 1.0;

  // 3. TREŚĆ WIDGETU
  if (hasReadyStreak && readyDef) {
    const queueCount = killstreakState.availableStreaks.length;
    if (isMobile) {
      drawKillstreakVectorIcon(ctx, readyDef.id, posX + 14, posY + widgetH / 2, 5.5, primaryAccent);

      ctx.font = '900 8.5px monospace';
      ctx.fillStyle = isHoldingMortarFlare ? '#fca5a5' : '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const chipText = isHoldingMortarFlare ? 'FLARA' : `${readyDef.short}`;
      ctx.fillText(chipText, posX + 24, posY + widgetH / 2 + 0.5);

      ctx.font = 'bold 7.5px monospace';
      ctx.fillStyle = primaryAccent;
      ctx.textAlign = 'right';
      ctx.fillText(queueCount > 1 ? `x${queueCount}` : 'TAP', posX + widgetW - 6, posY + widgetH / 2 + 0.5);
    } else {
      const usingPad = (typeof isGamepadPrimaryInput === 'function' && isGamepadPrimaryInput());
      const keyHint = isHoldingMortarFlare
        ? '[RZUC FLARE / ANULUJ]'
        : (usingPad ? '[D-PAD GÓRA / KLIK]' : '[KLAWISZ 4 / KLIK]');

      drawKillstreakVectorIcon(ctx, readyDef.id, posX + 22, posY + widgetH / 2, 10.5, primaryAccent);

      ctx.font = 'bold 11.5px monospace';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`${readyDef.tag} ${readyDef.short}`, posX + 41, posY + 8);

      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = primaryAccent;
      ctx.fillText(keyHint, posX + 41, posY + 28);

      if (queueCount > 1) {
        const pillText = `1/${queueCount}`;
        ctx.font = 'bold 8.5px monospace';
        ctx.fillStyle = '#facc15';
        ctx.textAlign = 'right';
        ctx.fillText(pillText, posX + widgetW - 8, posY + 9);
      }
    }
  } else {
    // STAN: POSTĘP W STRONĘ KOLEJNEGO WYBRANEGO KILLSTREAKA (SEGMENTOWY WSKAŹNIK)
    const streak = killstreakState.currentStreak || 0;
    const equippedDefs = getEquippedKillstreakDefs();
    const nextGoal = getNextKillstreakGoal(streak);
    const hasEquipped = equippedDefs.length > 0;
    const goalReq = nextGoal ? nextGoal.killsRequired : (hasEquipped ? Math.max(1, streak) : 0);
    const goalTag = nextGoal ? nextGoal.tag : (hasEquipped ? '[MAX]' : '[0/3]');
    const goalShort = nextGoal ? nextGoal.short : (hasEquipped ? 'SERIA' : 'BRAK');
    const goalAccent = nextGoal?.accent || '#38bdf8';

    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = killBump > 0.15 ? '#ffffff' : '#38bdf8';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(hasEquipped ? `SERIA: ${streak} / ${goalReq}` : `SERIA: ${streak}`, posX + 11, posY + 7);

    ctx.font = 'bold 8.5px monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`CEL: ${goalTag} ${goalShort}`, posX + 11, posY + 23);

    drawKillstreakVectorIcon(ctx, nextGoal?.id || 'UAV', posX + widgetW - 20, posY + 19, 8.5, '#64748b');

    // Segmentowy pasek postępu z płynnym dopełnieniem
    const barX = posX + 11;
    const barY = posY + widgetH - 10;
    const barW = widgetW - 22;
    const barH = 4.0;
    const smoothProg = (typeof uiAnim.smoothProgress === 'number')
      ? uiAnim.smoothProgress
      : (goalReq > 0 ? Math.max(0, Math.min(1, streak / goalReq)) : 0);

    ctx.fillStyle = 'rgba(51, 65, 85, 0.72)';
    ctx.fillRect(barX, barY, barW, barH);

    if (smoothProg > 0.005) {
      ctx.fillStyle = killBump > 0.2 ? '#ffffff' : goalAccent;
      ctx.fillRect(barX, barY, barW * smoothProg, barH);
    }

    // Podziałki segmentów odpowiadające liczbie wymaganych fragów
    if (goalReq > 1 && goalReq <= 12) {
      ctx.fillStyle = 'rgba(10, 18, 32, 0.90)';
      for (let seg = 1; seg < goalReq; seg++) {
        const sx = Math.round(barX + (barW * seg) / goalReq);
        ctx.fillRect(sx - 0.5, barY, 1, barH);
      }
    }
  }

  // Impuls błysku aktywacji na obramowaniu widgetu
  if (activateFlash > 0.02) {
    ctx.save();
    ctx.globalAlpha = activateFlash * 0.45;
    ctx.fillStyle = uiAnim.activateColor || '#ffffff';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(posX, posY, widgetW, widgetH, isMobile ? 4 : 6);
    else ctx.rect(posX, posY, widgetW, widgetH);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();

  // 3B. WIZUALNY STOS KART KOLEJNYCH GOTOWYCH NAGRÓD (gdy availableStreaks.length > 1)
  let topOfStackY = posY;
  if (hasReadyStreak && killstreakState.availableStreaks.length > 1) {
    const queued = killstreakState.availableStreaks.slice(1);
    const maxVisibleCards = isMobile ? 2 : 3;
    const visibleSlice = queued.slice(0, maxVisibleCards);
    const hiddenCount = Math.max(0, queued.length - maxVisibleCards);

    if (isMobile) {
      let curY = posY + widgetH + 3;
      for (let qIdx = 0; qIdx < visibleSlice.length; qIdx++) {
        const qDef = getKillstreakDef(visibleSlice[qIdx]);
        if (!qDef) continue;
        const cardW = widgetW - 4;
        const cardH = 15;
        const cardX = posX + 4;
        const qColor = qDef.accent || '#00e5ff';

        ctx.fillStyle = 'rgba(10, 18, 32, 0.80)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(cardX, curY, cardW, cardH, 3);
        else ctx.rect(cardX, curY, cardW, cardH);
        ctx.fill();

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        ctx.fillStyle = qColor;
        ctx.fillRect(cardX + 1, curY + 2, 2.5, cardH - 4);

        drawKillstreakVectorIcon(ctx, qDef.id, cardX + 11, curY + cardH / 2, 3.8, qColor);

        ctx.font = 'bold 7.5px monospace';
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`#${qIdx + 2} ${qDef.short}`, cardX + 19, curY + cardH / 2 + 0.5);

        if (qIdx === visibleSlice.length - 1 && hiddenCount > 0) {
          ctx.fillStyle = '#facc15';
          ctx.textAlign = 'right';
          ctx.fillText(`+${hiddenCount}`, cardX + cardW - 4, curY + cardH / 2 + 0.5);
        }
        curY += cardH + 2;
      }
    } else {
      let curY = posY - 4;
      for (let qIdx = 0; qIdx < visibleSlice.length; qIdx++) {
        const qDef = getKillstreakDef(visibleSlice[qIdx]);
        if (!qDef) continue;
        const stepShrink = (qIdx + 1) * 7;
        const cardW = widgetW - stepShrink * 2;
        const cardH = 21;
        const cardX = posX + stepShrink;
        const cardY = curY - cardH;
        const qColor = qDef.accent || '#00e5ff';

        ctx.fillStyle = 'rgba(10, 18, 32, 0.88)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(cardX, cardY, cardW, cardH, 4);
        else ctx.rect(cardX, cardY, cardW, cardH);
        ctx.fill();

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
        ctx.lineWidth = 1.0;
        ctx.stroke();

        // Kolorowy lewy pasek karty w kolejce
        ctx.fillStyle = qColor;
        ctx.fillRect(cardX + 1, cardY + 2, 3, cardH - 4);

        drawKillstreakVectorIcon(ctx, qDef.id, cardX + 14, cardY + cardH / 2, 5.5, qColor);

        ctx.font = 'bold 9.5px monospace';
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`#${qIdx + 2} ${qDef.short}`, cardX + 24, cardY + cardH / 2 + 0.5);

        if (qIdx === visibleSlice.length - 1 && hiddenCount > 0) {
          ctx.fillStyle = '#facc15';
          ctx.textAlign = 'right';
          ctx.fillText(`+${hiddenCount}`, cardX + cardW - 7, cardY + cardH / 2 + 0.5);
        } else {
          ctx.font = 'bold 8px monospace';
          ctx.fillStyle = qColor;
          ctx.textAlign = 'right';
          ctx.fillText('KOLEJKA', cardX + cardW - 7, cardY + cardH / 2 + 0.5);
        }

        curY = cardY - 3;
      }
      topOfStackY = curY + 1;
    }
  }

  // 4. WSKAŹNIKI CZASU AKTYWNYCH SYSTEMÓW WSPARCIA (UAV / DRON / SENTRY / VTOL)
  if (activeTimers.length > 0) {
    if (isMobile) {
      let pillRight = vtolLeftCursor;
      for (let tIdx = 0; tIdx < activeTimers.length; tIdx++) {
        const tItem = activeTimers[tIdx];
        const timeLeft = Math.ceil(Math.max(0, tItem.timeRemaining));
        const ratio = Math.max(0, Math.min(1, tItem.timeRemaining / Math.max(1, tItem.duration)));
        const badgeW = 62;
        const badgeH = 16;
        const badgeX = pillRight - badgeW;
        const badgeY = 8;
        pillRight = badgeX - 4;

        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 3);
        else ctx.rect(badgeX, badgeY, badgeW, badgeH);
        ctx.fillStyle = 'rgba(6, 20, 34, 0.78)';
        ctx.fill();

        ctx.strokeStyle = tItem.color;
        ctx.lineWidth = 0.9;
        ctx.stroke();

        ctx.fillStyle = tItem.color;
        ctx.fillRect(badgeX + 2, badgeY + badgeH - 2.5, (badgeW - 4) * ratio, 1.5);

        ctx.font = 'bold 8px monospace';
        ctx.fillStyle = tItem.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${tItem.short} ${timeLeft}s`, badgeX + badgeW / 2, badgeY + 7);
      }
    } else {
      let badgeBottomY = topOfStackY - 6;
      for (let tIdx = 0; tIdx < activeTimers.length; tIdx++) {
        const tItem = activeTimers[tIdx];
        const timeLeft = Math.ceil(Math.max(0, tItem.timeRemaining));
        const ratio = Math.max(0, Math.min(1, tItem.timeRemaining / Math.max(1, tItem.duration)));
        const badgeW = 148;
        const badgeH = 18;
        const badgeX = posX + (widgetW - badgeW) / 2;
        const badgeY = badgeBottomY - badgeH;

        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 4);
        else ctx.rect(badgeX, badgeY, badgeW, badgeH);
        ctx.fillStyle = 'rgba(6, 20, 34, 0.92)';
        ctx.fill();

        ctx.strokeStyle = tItem.color;
        ctx.lineWidth = 1.0;
        ctx.stroke();

        ctx.fillStyle = tItem.color;
        ctx.fillRect(badgeX + 3, badgeY + badgeH - 3, (badgeW - 6) * ratio, 1.6);

        ctx.font = 'bold 8.5px monospace';
        ctx.fillStyle = tItem.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`[${tItem.short} AKTYWNY: ${timeLeft}S]`, badgeX + badgeW / 2, badgeY + badgeH / 2 - 1);

        badgeBottomY = badgeY - 4;
      }
    }
  }

  // 5. BANNER POWIADOMIENIA
  drawKillstreakNotificationBanner(ctx, W, H, isMobile, uiAnim);

  drawSentryPlacementHudButton(ctx, W, H, isMobile, player);
  ctx.restore();
}
