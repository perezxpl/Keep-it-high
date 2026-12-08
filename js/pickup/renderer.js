// =========================================================================
// PICKUP/RENDERER.JS - RENDEROWANIE LEŻĄCEJ BRONI ORAZ INTERAKTYWNEGO PRZYCISKU
// Standard: Zero emojis, modularyzacja ES, strict DAG
// =========================================================================

import { getWeaponSprite } from '../loadout/weaponPreviews.js';
import { getCanvasLogicalWidth, getCanvasLogicalHeight } from '../camera.js';
import { isGamepadPrimaryInput, getGamepadStyle } from '../input/gamepad.js';
import { pickupState, pickupPromptState } from './state.js';
import { getGroundSurfaceBelow } from './logic.js';

/**
 * Renderuje upuszczone bronie lezace w swiecie gry
 */
export function drawPickupsWorld(ctx, camera) {
  if (!ctx || pickupState.droppedWeapons.length === 0) return;

  const camW = typeof getCanvasLogicalWidth === 'function' ? getCanvasLogicalWidth() : 1920;
  const camH = typeof getCanvasLogicalHeight === 'function' ? getCanvasLogicalHeight() : 1080;
  const zoom = camera && camera.zoom ? camera.zoom : 1;
  const viewW = camera?.viewWidth || (camW / zoom);
  const viewH = camera?.viewHeight || (camH / zoom);
  const margin = 80;
  const minX = (camera?.x || 0) - margin;
  const maxX = (camera?.x || 0) + viewW + margin;
  const minY = (camera?.y || 0) - margin;
  const maxY = (camera?.y || 0) + viewH + margin;

  const now = performance.now();

  for (let i = 0; i < pickupState.droppedWeapons.length; i++) {
    const dw = pickupState.droppedWeapons[i];
    if (dw.x < minX || dw.x > maxX || dw.y < minY || dw.y > maxY) continue;

    // Miganie ostrzegawcze w ostatnich 4 sekundach trwania (z pelnych 15 sekund)
    if (dw.life < 4.0) {
      const blink = Math.sin(now * 0.02);
      if (blink < -0.2) continue;
    }

    // 1. Cien rzucany na podloze:
    // Jesli bron lezy (isGrounded) - cien jest tuz pod nia na plasko (bez rotacji broni).
    // Jesli bron opada w powietrzu - rzutujemy cien na powierzchnie ponizej ze stopniowym zanikaniem.
    if (dw.isGrounded) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(dw.x, dw.y + 4, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      if (dw._cachedSurfaceY === undefined || Math.abs((dw._cachedX || 0) - dw.x) > 16) {
        dw._cachedSurfaceY = getGroundSurfaceBelow(dw.x, dw.y, dw.startY);
        dw._cachedX = dw.x;
      }
      const surfaceBelowY = dw._cachedSurfaceY;
      if (surfaceBelowY >= dw.y) {
        const heightAbove = surfaceBelowY - dw.y;
        const shadowFactor = Math.max(0.15, Math.min(1.0, 1.0 - heightAbove / 250));
        ctx.fillStyle = `rgba(0, 0, 0, ${0.40 * shadowFactor})`;
        ctx.beginPath();
        ctx.ellipse(dw.x, surfaceBelowY, 18 * shadowFactor, 5 * shadowFactor, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Taktyczny kolor poswiaty w zaleznosci od klasy uzbrojenia (tylko gdy bron lezy stabilnie)
    let badgeBorderColor = '#06b6d4';
    if (dw.isMelee) {
      badgeBorderColor = '#ef4444';
    } else if (dw.weaponId === 'GLOCK' || dw.weaponId === 'REVOLVER' || dw.weaponId === 'SAWED_OFF' || dw.weaponId === 'RPG7') {
      badgeBorderColor = '#f59e0b';
    }

    if (dw.isGrounded) {
      let glowColor = 'rgba(6, 182, 212, 0.22)';
      if (dw.isMelee) {
        glowColor = 'rgba(239, 68, 68, 0.22)';
      } else if (dw.weaponId === 'GLOCK' || dw.weaponId === 'REVOLVER' || dw.weaponId === 'SAWED_OFF' || dw.weaponId === 'RPG7') {
        glowColor = 'rgba(245, 158, 11, 0.22)';
      }
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.005 + i);
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.ellipse(dw.x, dw.y + 2, 22 + pulse * 6, 8 + pulse * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Rysowanie sprite'a broni lub realistycznej sylwetki
    ctx.save();
    ctx.translate(dw.x, dw.y);
    if (!dw.isGrounded) {
      ctx.rotate(dw.rot);
    }
    ctx.scale(dw.facing || 1, 1);

    const sprite = getWeaponSprite(dw.weaponId);
    let drewSprite = false;

    if (sprite && sprite.complete && sprite.naturalWidth > 0) {
      const isHandgun = (dw.weaponId === 'GLOCK' || dw.weaponId === 'REVOLVER' || dw.weaponId === 'SAWED_OFF');
      const targetW = dw.isMelee ? 28 : (isHandgun ? 24 : (dw.weaponId === 'RPG7' ? 52 : 44));
      const scale = targetW / sprite.naturalWidth;
      const targetH = sprite.naturalHeight * scale;
      ctx.drawImage(sprite, -targetW * 0.5, -targetH * 0.65, targetW, targetH);
      drewSprite = true;
    }

    if (!drewSprite) {
      // Rezerwowa sylwetka wektorowa
      if (dw.weaponId === 'AK47') {
        ctx.fillStyle = '#78350f';
        ctx.fillRect(-10, -1.5, 7, 3);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-3, -2, 16, 4);
        ctx.fillStyle = '#334155';
        ctx.fillRect(4, 2, 4, 5);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(13, -1, 10, 2);
      } else if (dw.weaponId === 'GLOCK') {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-2, 0, 3.5, 5.5);
        ctx.fillStyle = '#27272a';
        ctx.fillRect(-4, -2.5, 12, 3.0);
        ctx.fillStyle = '#090d16';
        ctx.fillRect(8, -1.8, 2, 1.6);
      } else {
        ctx.fillStyle = '#3f2712';
        ctx.fillRect(-8, -1.5, 7, 3.5);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-1, -2.5, 13, 5);
        ctx.fillStyle = '#334155';
        ctx.fillRect(12, -2, 14, 3);
      }
    }
    ctx.restore();

    // 4. Miniaturowy taktyczny identyfikator amunicji nad lezaca bronia (tylko gdy uziemiona)
    if (dw.isGrounded) {
      ctx.save();
      ctx.translate(dw.x, dw.y - 16);
      ctx.font = 'bold 9px monospace';
      const labelText = dw.isMelee ? (dw.name || 'BIAŁA') : `${dw.name || dw.weaponId} ${dw.currentAmmo}/${dw.reserveAmmo}`;
      const textMetrics = ctx.measureText(labelText);
      const badgeW = Math.max(46, textMetrics.width + 12);

      ctx.fillStyle = 'rgba(9, 9, 11, 0.88)';
      ctx.strokeStyle = badgeBorderColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-badgeW * 0.5, -9, badgeW, 16, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = dw.isMelee ? '#f87171' : '#38bdf8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, 0, -1);
      ctx.restore();
    }
  }
}

/**
 * Renderuje interaktywny plywajacy przycisk podnoszenia na ekranie.
 * - PC / Pad: kompaktowa pastylka [E] / [X] / [Kwadrat] pod bronia.
 * - Dotyk (Mobile): kompaktowy przycisk kontekstowy kilka pikseli pod stopami postaci
 *   (zarowno dla broni z ziemi, jak i zrzutu) — bez paska postepu na przycisku (postep rysuje prawy drazek).
 * 100% mobile GPU safe: ZERO gradientow, ZERO shadowBlur, ZERO clip, save === restore.
 */
export function drawPickupPrompt(ctx, camera, isTouchDevice = false) {
  const pState = pickupPromptState;
  const candidate = pState.currentInteractable;
  if (!ctx || !candidate || pState.promptAlpha <= 0.02) return;

  const btn = pState.touchButtonBounds;
  if (!btn || !btn.active) return;
  const alpha = pState.promptAlpha;
  const prog = Math.max(0, Math.min(1.0, candidate.progress || 0));

  ctx.save();
  try {
    ctx.globalAlpha = alpha;

    const cx = btn.x;
    const cy = btn.y;

    let mainColor = '#0891b2';
    let accentColor = '#22d3ee';
    let actionWord = 'ZAMIE\u0143';

    if (candidate.type === 'CARE_PACKAGE') {
      if (candidate.packageType === 'SENTRY_GUN') {
        mainColor = '#06b6d4';
        accentColor = '#38bdf8';
        actionWord = 'SENTRY';
      } else {
        mainColor = '#10b981';
        accentColor = '#34d399';
        actionWord = 'ZRZUT';
      }
    } else if (candidate.type === 'TOMAHAWK') {
      mainColor = '#f59e0b';
      accentColor = '#fbbf24';
      actionWord = 'PODNIES';
    } else if (isTouchDevice) {
      mainColor = '#f59e0b';
      accentColor = '#fbbf24';
    }

    if (!isTouchDevice) {
      // Widok PC (klawiatura lub fizyczny pad): kompaktowa, niezaslaniajaca postaci pastylka pod bronia
      const useGamepad = isGamepadPrimaryInput();
      const padStyle = useGamepad ? getGamepadStyle() : 'KEYBOARD';

      ctx.font = '800 9.5px system-ui, sans-serif';
      const labelW = ctx.measureText(actionWord).width;
      const iconBoxW = 15;
      const padX = 6;
      const gap = 5;
      const pillW = Math.ceil(padX + iconBoxW + gap + labelW + padX);
      const pillH = 21;
      const pillX = Math.round(cx - pillW * 0.5);
      const pillY = Math.round(cy - pillH * 0.5);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
      ctx.strokeStyle = mainColor;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(pillX, pillY, pillW, pillH, 5);
      else ctx.rect(pillX, pillY, pillW, pillH);
      ctx.fill();
      ctx.stroke();

      const iconCx = pillX + padX + iconBoxW * 0.5;
      const iconCy = pillY + pillH * 0.5;

      if (useGamepad) {
        const isPs = (padStyle === 'PLAYSTATION');
        ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
        ctx.strokeStyle = isPs ? '#f472b6' : '#38bdf8';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(iconCx, iconCy, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (isPs) {
          ctx.strokeStyle = '#f472b6';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(iconCx - 2.6, iconCy - 2.6, 5.2, 5.2);
        } else {
          ctx.fillStyle = '#e0f2fe';
          ctx.font = '900 8.5px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('X', iconCx, iconCy + 0.5);
        }
      } else {
        const keySize = 14;
        const kx = Math.round(iconCx - keySize * 0.5);
        const ky = Math.round(iconCy - keySize * 0.5);
        ctx.fillStyle = 'rgba(30, 41, 59, 0.98)';
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(kx, ky, keySize, keySize, 3);
        else ctx.rect(kx, ky, keySize, keySize);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 9px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('E', iconCx, iconCy + 0.5);
      }

      ctx.fillStyle = accentColor;
      ctx.font = '800 9.5px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(actionWord, pillX + padX + iconBoxW + gap, iconCy + 0.5);

      if (prog > 0.01) {
        const barPad = 3;
        const barW = Math.max(0, (pillW - barPad * 2) * prog);
        ctx.fillStyle = accentColor;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(pillX + barPad, pillY + pillH - 3, barW, 2, 1);
        else ctx.rect(pillX + barPad, pillY + pillH - 3, barW, 2);
        ctx.fill();
      }
      return;
    }

    // Widok Mobilny / Dotykowy: kompaktowy przycisk kontekstowy kilka pikseli pod stopami postaci
    // ZERO paska postepu na przycisku (caly efekt ladowania jest na prawym drazku!), ZERO gradientow/shadowBlur
    const isPressed = !!(pState.isHoldingTouch || pState.isHoldingMouse);
    const shortName = String(candidate.label || 'BRON').toUpperCase().slice(0, 10);
    const touchText = (candidate.type === 'WEAPON')
      ? `ZAMIANA: ${shortName}`
      : (candidate.type === 'CARE_PACKAGE'
        ? (candidate.packageType === 'SENTRY_GUN' ? 'SENTRY' : 'ZRZUT')
        : 'PODNIES');

    ctx.font = '800 10.5px system-ui, sans-serif';
    const measuredW = ctx.measureText(touchText).width;
    const pillW = Math.max(btn.w || 88, Math.ceil(measuredW + 22));
    const pillH = btn.h || 28;
    const pillX = Math.round(cx - pillW * 0.5);
    const pillY = Math.round(cy - pillH * 0.5);
    const rad = Math.round(pillH * 0.5);

    // Zewnetrzna ciemna otoczka kontrastowa (czytelna na jasnym niebie ARENA_1)
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(pillX, pillY, pillW, pillH, rad);
    else ctx.rect(pillX, pillY, pillW, pillH);
    ctx.stroke();

    // Polprzezroczyste tlo przycisku (delikatne rozjasnienie w stanie active/pressed)
    ctx.fillStyle = isPressed ? 'rgba(30, 41, 59, 0.94)' : 'rgba(10, 15, 28, 0.84)';
    ctx.fill();

    // Kolorowy obrys akcentowy (#f59e0b bron / #10b981 zrzut)
    ctx.strokeStyle = isPressed ? accentColor : mainColor;
    ctx.lineWidth = isPressed ? 2.0 : 1.5;
    ctx.stroke();

    // Etykieta tekstowa
    ctx.fillStyle = isPressed ? '#ffffff' : '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(touchText, cx, cy + 0.5);
  } finally {
    ctx.restore();
  }
}

/**
 * Rysuje efekt ladowania przytrzymania (0 -> 100%) bezposrednio na obwodzie PRAWEGO DRAZKA.
 * Wspolny dla zamiany/podnoszenia broni (#f59e0b bursztyn/zloto) i otwierania zrzutow (#10b981 szmaragd).
 * 100% mobile GPU safe: czyste ctx.arc + ctx.stroke, ZERO clip/gradient/shadowBlur/filter/gCO, save === restore.
 */
export function drawRightStickPickupProgress(ctx, rightStick, time = 0) {
  if (!ctx || !rightStick || !(rightStick.baseX > 0)) return;
  const rsp = pickupPromptState.rightStickProgress;
  if (!rsp) return;

  const isHolding = !!(rsp.active && rsp.progress > 0.001);
  const isFlashing = rsp.flashTimer > 0.001;
  if (!isHolding && !isFlashing) return;

  const bx = rightStick.baseX;
  const by = rightStick.baseY;
  const maxR = rightStick.maxRadius || 58;
  const ringR = maxR + 3.5;

  const activeType = isHolding ? rsp.type : rsp.flashType;
  const isCrate = (activeType === 'CARE_PACKAGE');
  const mainCol = isCrate ? '#10b981' : '#f59e0b';
  const brightCol = isCrate ? '#d1fae5' : '#fef3c7';
  const haloRgb = isCrate ? '16, 185, 129' : '245, 158, 11';

  ctx.save();
  try {
    ctx.lineCap = 'round';

    if (isHolding) {
      const prog = Math.max(0, Math.min(1, rsp.progress));
      const startAng = -Math.PI * 0.5;
      const endAng = startAng + prog * Math.PI * 2;

      // 1. Ciemny pierscien kontrastowy pod lukiem (pelna czytelnosc w sloncu ARENA_1)
      ctx.beginPath();
      ctx.arc(bx, by, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(4, 9, 20, 0.72)';
      ctx.lineWidth = 7.0;
      ctx.stroke();

      // 2. Subtelne rozjasnienie calego obwodu w miare dobiegania do 100%
      ctx.beginPath();
      ctx.arc(bx, by, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${haloRgb}, ${(0.16 + prog * 0.32).toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // 3. Glowny plynny luk postepu (radial progress arc)
      ctx.beginPath();
      ctx.arc(bx, by, ringR, startAng, endAng, false);
      ctx.strokeStyle = mainCol;
      ctx.lineWidth = 4.6;
      ctx.stroke();

      // 4. Jasny wewnetrzny rdzen luku dla maksymalnej wyrazistosci
      ctx.beginPath();
      ctx.arc(bx, by, ringR, startAng, endAng, false);
      ctx.strokeStyle = brightCol;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 5. Krotki blysk potwierdzenia po ukonczeniu (100%)
    if (isFlashing) {
      const flashFrac = Math.max(0, Math.min(1, rsp.flashTimer / 0.28));
      const expandR = ringR + (1 - flashFrac) * 8;
      ctx.beginPath();
      ctx.arc(bx, by, expandR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${haloRgb}, ${(flashFrac * 0.85).toFixed(3)})`;
      ctx.lineWidth = 3.2 * flashFrac + 1.0;
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }
}
