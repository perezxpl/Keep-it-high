// =========================================================================
// UI/CLASSSELECTMODAL.JS - MODAL WYBORU PLCI POSTACI NA CANVASIE
// Wydzielony moduł z js/main.js
// =========================================================================

import { GAME_STATES } from '../config.js';
import { W, H, mouseScreenPos } from '../world.js';

export const CLASS_CARDS = [
  {
    id: 'male',
    name: 'OPERATOR',
    key: '1',
    color: '#38bdf8',
    glowColor: 'rgba(56, 189, 248, 0.45)',
    role: 'PROFIL BAZOWY',
    attribute: 'PLECAK ODRZUTOWY (JETPACK)',
    desc: 'Ujednolicony operator bazowy. Wygląd ustawisz w Kreatorze Postaci.',
    stats: ['Zdrowie: 100 HP', 'Napęd: Jetpack']
  },
  {
    id: 'female',
    name: 'OPERATOR',
    key: '2',
    color: '#00e5ff',
    glowColor: 'rgba(0, 229, 255, 0.45)',
    role: 'PROFIL BAZOWY',
    attribute: 'PLECAK ODRZUTOWY (JETPACK)',
    desc: 'Ujednolicony operator bazowy. Wygląd ustawisz w Kreatorze Postaci.',
    stats: ['Zdrowie: 100 HP', 'Napęd: Jetpack']
  }
];

function drawGenderSymbolCanvas(ctx, cx, cy, size, genderId, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.2, size * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (genderId === 'female') {
    const r = size * 0.30;
    ctx.beginPath();
    ctx.arc(0, -size * 0.16, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.16 + r);
    ctx.lineTo(0, size * 0.48);
    ctx.moveTo(-size * 0.22, size * 0.26);
    ctx.lineTo(size * 0.22, size * 0.26);
    ctx.stroke();
  } else {
    const r = size * 0.30;
    ctx.beginPath();
    ctx.arc(-size * 0.10, size * 0.14, r, 0, Math.PI * 2);
    ctx.stroke();
    const ox = -size * 0.10 + r * 0.707;
    const oy = size * 0.14 - r * 0.707;
    const tx = size * 0.42;
    const ty = -size * 0.38;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(tx, ty);
    ctx.moveTo(tx - size * 0.28, ty);
    ctx.lineTo(tx, ty);
    ctx.lineTo(tx, ty + size * 0.28);
    ctx.stroke();
  }
  ctx.restore();
}

function wrapText(context, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let curY = y;
  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + ' ';
    const metrics = context.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      context.fillText(line.trim(), x, curY);
      line = words[n] + ' ';
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  context.fillText(line.trim(), x, curY);
  return curY + lineHeight;
}

export function getCanvasCoords(screenX, screenY) {
  if (typeof document === 'undefined') return { x: screenX, y: screenY };
  const canvasEl = document.getElementById('game') || document.querySelector('canvas');
  if (!canvasEl) return { x: screenX, y: screenY };
  const rect = canvasEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return { x: screenX, y: screenY };
  const scaleX = (canvasEl.width || W) / rect.width;
  const scaleY = (canvasEl.height || H) / rect.height;
  return {
    x: (screenX - rect.left) * scaleX,
    y: (screenY - rect.top) * scaleY
  };
}

export function getClassSelectBackRect(modalW = Math.min(940, W - 32), modalH = Math.min(500, H - 32)) {
  const modalX = (W - modalW) / 2;
  const modalY = (H - modalH) / 2;
  return {
    x: modalX + modalW - 140,
    y: modalY + 14,
    w: 124,
    h: 30
  };
}

export function isClassSelectBackClicked(screenX, screenY) {
  const canvasPos = getCanvasCoords(screenX, screenY);
  const btn = getClassSelectBackRect();
  return (canvasPos.x >= btn.x && canvasPos.x <= btn.x + btn.w &&
          canvasPos.y >= btn.y && canvasPos.y <= btn.y + btn.h);
}

export function getClassCardRects(modalW = Math.min(940, W - 32), modalH = Math.min(500, H - 32)) {
  const modalX = (W - modalW) / 2;
  const modalY = (H - modalH) / 2;
  const cardPadding = 18;
  const gap = 14;
  const totalGaps = gap * (CLASS_CARDS.length - 1);
  const availableW = modalW - (cardPadding * 2) - totalGaps;
  const cardW = Math.floor(availableW / CLASS_CARDS.length);
  const cardH = modalH - 114;
  const startY = modalY + 98;

  return CLASS_CARDS.map((card, i) => ({
    card,
    x: modalX + cardPadding + i * (cardW + gap),
    y: startY,
    w: cardW,
    h: cardH
  }));
}

export function getHoveredClassCard(screenX, screenY, currentGameState = (typeof window !== 'undefined' && window.GAME_STATE ? window.GAME_STATE.current : 'CLASS_SELECT')) {
  if (currentGameState !== GAME_STATES.CLASS_SELECT && currentGameState !== 'CLASS_SELECT') return null;
  const canvasPos = getCanvasCoords(screenX, screenY);
  const rects = getClassCardRects();
  for (const item of rects) {
    if (canvasPos.x >= item.x && canvasPos.x <= item.x + item.w &&
      canvasPos.y >= item.y && canvasPos.y <= item.y + item.h) {
      return item.card;
    }
  }
  return null;
}

export function drawClassSelectModal(ctx, mouseScreenX = (mouseScreenPos ? mouseScreenPos.x : 640), mouseScreenY = (mouseScreenPos ? mouseScreenPos.y : 360)) {
  ctx.save();

  // 1. Półprzezroczyste ciemne tło (vignette / backdrop)
  ctx.fillStyle = 'rgba(5, 8, 18, 0.78)';
  ctx.fillRect(0, 0, W, H);

  // Radialny glow w tle modalu
  const bgGlow = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, Math.max(W, H) * 0.55);
  bgGlow.addColorStop(0, 'rgba(0, 229, 255, 0.10)');
  bgGlow.addColorStop(0.5, 'rgba(15, 23, 42, 0.25)');
  bgGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bgGlow;
  ctx.fillRect(0, 0, W, H);

  // 2. Wymiary i pozycjonowanie modalu
  const modalW = Math.min(940, W - 32);
  const modalH = Math.min(500, H - 32);
  const modalX = (W - modalW) / 2;
  const modalY = (H - modalH) / 2;

  // Główny korpus okna modalu z neonową ramką
  ctx.save();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;

  const panelGrad = ctx.createLinearGradient(modalX, modalY, modalX, modalY + modalH);
  panelGrad.addColorStop(0, 'rgba(15, 23, 42, 0.96)');
  panelGrad.addColorStop(1, 'rgba(9, 14, 26, 0.98)');
  ctx.fillStyle = panelGrad;
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.65)';
  ctx.lineWidth = 1.8;

  if (ctx.roundRect) {
    ctx.beginPath();
    ctx.roundRect(modalX, modalY, modalW, modalH, 16);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.rect(modalX, modalY, modalW, modalH);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Wewnętrzny pasek nagłówkowy
  ctx.save();
  ctx.textAlign = 'center';

  // Badge kategorii
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = '#00e5ff';
  ctx.fillText('PROTOKÓŁ ROZGRYWKI • WYBÓR POSTACI', W / 2, modalY + 34);

  // Główny nagłówek
  ctx.font = '900 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('WYBIERZ OPERATORA', W / 2, modalY + 62);

  // Podtytuł z instrukcją
  ctx.font = '600 12px "Segoe UI", monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('WYBIERZ [1-2] LUB KLIKNIJ KAFELEK MYSZKĄ ABY ROZPOCZĄĆ', W / 2, modalY + 82);

  // Przycisk "POWRÓT (ESC)" w prawym górnym rogu modalu
  const mouseCanvas = getCanvasCoords(mouseScreenX, mouseScreenY);
  const backBtn = getClassSelectBackRect(modalW, modalH);
  const isBackHovered = (mouseCanvas.x >= backBtn.x && mouseCanvas.x <= backBtn.x + backBtn.w &&
                         mouseCanvas.y >= backBtn.y && mouseCanvas.y <= backBtn.y + backBtn.h);

  ctx.fillStyle = isBackHovered ? 'rgba(239, 68, 68, 0.25)' : 'rgba(255, 255, 255, 0.08)';
  ctx.strokeStyle = isBackHovered ? '#ef4444' : 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.2;
  if (ctx.roundRect) {
    ctx.beginPath();
    ctx.roundRect(backBtn.x, backBtn.y, backBtn.w, backBtn.h, 6);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillRect(backBtn.x, backBtn.y, backBtn.w, backBtn.h);
    ctx.strokeRect(backBtn.x, backBtn.y, backBtn.w, backBtn.h);
  }
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isBackHovered ? '#ffffff' : '#cbd5e1';
  ctx.fillText('‹ POWRÓT (ESC)', backBtn.x + backBtn.w / 2, backBtn.y + backBtn.h / 2);

  // Linia podziału
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(modalX + 24, modalY + 92);
  ctx.lineTo(modalX + modalW - 24, modalY + 92);
  ctx.stroke();
  ctx.restore();

  // 3. Rysowanie kafelków płci
  const cardRects = getClassCardRects(modalW, modalH);

  cardRects.forEach(({ card, x, y, w, h }) => {
    const isHovered = mouseCanvas.x >= x && mouseCanvas.x <= x + w &&
      mouseCanvas.y >= y && mouseCanvas.y <= y + h;

    ctx.save();

    // Tło kafelka
    const cardBg = ctx.createLinearGradient(x, y, x, y + h);
    if (isHovered) {
      cardBg.addColorStop(0, 'rgba(30, 41, 59, 0.95)');
      cardBg.addColorStop(1, 'rgba(15, 23, 42, 0.98)');
      ctx.strokeStyle = card.color;
      ctx.lineWidth = 2.4;
    } else {
      cardBg.addColorStop(0, 'rgba(15, 23, 42, 0.75)');
      cardBg.addColorStop(1, 'rgba(10, 15, 26, 0.88)');
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1.2;
    }

    ctx.fillStyle = cardBg;
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 12);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Akcent górny kafelka w kolorze klasy
    ctx.save();
    ctx.fillStyle = card.color;
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(x + 12, y + 2, w - 24, 3, 2);
      ctx.fill();
    } else {
      ctx.fillRect(x + 12, y + 2, w - 24, 3);
    }
    ctx.restore();

    // Badge klawisza skrótu [ 1 ], [ 2 ], itd.
    ctx.save();
    const badgeW = 34;
    const badgeH = 22;
    const badgeX = x + w - badgeW - 12;
    const badgeY = y + 14;

    ctx.fillStyle = isHovered ? card.color : 'rgba(255, 255, 255, 0.08)';
    ctx.strokeStyle = isHovered ? '#ffffff' : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;

    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 6);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
      ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);
    }

    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isHovered ? '#0f172a' : '#f1f5f9';
    ctx.fillText(`[${card.key}]`, badgeX + badgeW / 2, badgeY + badgeH / 2);
    ctx.restore();

    // Ikona wektorowa płci zamiast etykiety tekstowej
    ctx.save();
    ctx.textAlign = 'left';
    drawGenderSymbolCanvas(ctx, x + 28, y + 26, 22, card.id, isHovered ? '#ffffff' : card.color);

    // Atrybut główny
    ctx.font = 'bold 11px "Segoe UI", monospace';
    ctx.fillStyle = card.color;
    ctx.fillText(card.attribute, x + 16, y + 52);

    // Rola / kategoria
    ctx.font = '600 10px monospace';
    ctx.fillStyle = '#64748b';
    ctx.fillText(card.role, x + 16, y + 66);

    // Linia wewnątrz kafelka
    ctx.strokeStyle = isHovered ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 16, y + 76);
    ctx.lineTo(x + w - 16, y + 76);
    ctx.stroke();

    // Krótki opis roli
    ctx.font = '11px "Segoe UI", sans-serif';
    ctx.fillStyle = '#94a3b8';
    wrapText(ctx, card.desc, x + 16, y + 94, w - 32, 16);

    // Wypunktowane atrybuty / statystyki
    let statY = y + 155;
    for (const stat of card.stats) {
      ctx.font = 'bold 10px "Segoe UI", monospace';
      ctx.fillStyle = isHovered ? '#f1f5f9' : '#cbd5e1';
      ctx.fillText(`• ${stat}`, x + 16, statY);
      statY += 20;
    }

    // Dolny przycisk "WYBIERZ [klawisz]"
    const btnH = 34;
    const btnY = y + h - btnH - 14;
    const btnW = w - 32;
    const btnX = x + 16;

    const btnGrad = ctx.createLinearGradient(btnX, btnY, btnX, btnY + btnH);
    if (isHovered) {
      btnGrad.addColorStop(0, card.color);
      btnGrad.addColorStop(1, card.color);
      ctx.strokeStyle = '#ffffff';
    } else {
      btnGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      btnGrad.addColorStop(1, 'rgba(255, 255, 255, 0.03)');
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    }

    ctx.fillStyle = btnGrad;
    ctx.lineWidth = 1.2;

    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(btnX, btnY, btnW, btnH, 8);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.rect(btnX, btnY, btnW, btnH);
      ctx.fill();
      ctx.stroke();
    }

    ctx.font = 'bold 11px "Segoe UI", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isHovered ? '#0f172a' : '#f1f5f9';
    ctx.fillText(isHovered ? `▶ WYBIERZ [${card.key}]` : `WYBIERZ [${card.key}]`, btnX + btnW / 2, btnY + btnH / 2);

    ctx.restore();
  });

  ctx.restore();
}
