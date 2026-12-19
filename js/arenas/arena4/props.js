// =========================================================================
// ARENAS/ARENA4/PROPS.JS - ELEMENTY INDUSTRIALNE I POPIELATE KRAWEDZIE 2.5D
// Wszystkie elementy sa wypalane RAZ w calderaCanvas (ZERO kosztu per frame)
// ZERO ctx.clip(), ZERO ctx.shadowBlur, ZERO EMOJIS
// =========================================================================

/**
 * Pasy ostrzegawcze (bursztyn/czern) bez ctx.clip() - czyste rownolegloboki
 */
export function drawHazardStripesNoClip(ctx, x, y, w, h, worn = true) {
  ctx.save();
  ctx.fillStyle = worn ? '#D97706' : '#F59E0B';
  ctx.fillRect(x, y, w, h);

  const stripeStep = 10;
  const stripeW = 5;
  ctx.fillStyle = '#14151A';
  for (let sx = x; sx < x + w; sx += stripeStep) {
    const endX = Math.min(x + w, sx + stripeW);
    const botLeft = Math.max(x, sx - 2);
    const botRight = Math.min(x + w, endX - 2);
    if (botRight <= botLeft && endX <= sx) continue;
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.lineTo(endX, y);
    ctx.lineTo(botRight, y + h);
    ctx.lineTo(botLeft, y + h);
    ctx.closePath();
    ctx.fill();
  }

  // Wytarcie / sadza na pasach
  if (worn) {
    ctx.fillStyle = 'rgba(18, 20, 26, 0.28)';
    ctx.fillRect(x, y + h - 1.5, w, 1.5);
  }
  ctx.restore();
}

/**
 * Wyrazna popielata gorna krawedz skaly/pomostu (#636B7A) ulatwiajaca czytelnosc walki
 */
export function drawAshTopEdge(ctx, x1, y1, x2, y2, width = 3.2) {
  ctx.save();
  ctx.lineCap = 'square';
  ctx.strokeStyle = '#636B7A';
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1 + 1);
  ctx.lineTo(x2, y2 + 1);
  ctx.stroke();

  // Cienkie jasne musniecie popiolu
  ctx.strokeStyle = '#8F98A8';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x1 + 2, y1);
  ctx.lineTo(x2 - 2, y2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Cieply pomaranczowy rim-light (#FF7A18) od spodu odbity od jeziora magmy
 */
export function drawMagmaUndersideRim(ctx, x1, y1, x2, y2, alpha = 0.72) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(255, 122, 24, ${(alpha * 0.30).toFixed(3)})`;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(255, 138, 36, ${alpha.toFixed(3)})`;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Kotwa stalowa w skale ze zwisajacym luznym lancuchem (detal pod platforma)
 */
export function drawHangingAnchorChain(ctx, x, y, length = 72) {
  ctx.save();
  // Plyta kotwiąca
  ctx.fillStyle = '#1E222D';
  ctx.fillRect(x - 9, y - 3, 18, 9);
  ctx.strokeStyle = '#4A5368';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x - 9, y - 3, 18, 9);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(x - 6, y, 2.5, 2.5);
  ctx.fillRect(x + 3.5, y, 2.5, 2.5);

  const linkH = 11;
  let curY = y + 6;
  let idx = 0;
  while (curY < y + length) {
    const sway = Math.sin(idx * 0.55) * 1.6;
    if (idx % 2 === 0) {
      ctx.fillStyle = '#2B3140';
      ctx.strokeStyle = '#525C72';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(x + sway, curY + linkH * 0.45, 3.8, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0D1016';
      ctx.beginPath();
      ctx.ellipse(x + sway, curY + linkH * 0.45, 1.5, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#394154';
      ctx.fillRect(x + sway - 1.8, curY + 1, 3.6, linkH - 2);
      ctx.fillStyle = '#6B768F';
      ctx.fillRect(x + sway - 0.8, curY + 2, 1.2, linkH - 4);
    }
    curY += linkH - 1.5;
    idx++;
  }

  // Cieple podswietlenie ostatniego ogniwa od lawy
  ctx.fillStyle = 'rgba(255, 122, 24, 0.55)';
  ctx.fillRect(x - 2, curY - 4, 4, 2);
  ctx.restore();
}

/**
 * Niekolizyjna skrzynka zaworowa z manometrem i kolem zaworu
 */
export function drawValveBoxProp(ctx, x, groundY, flip = false) {
  ctx.save();
  const dir = flip ? -1 : 1;
  const w = 28;
  const h = 24;
  const y = groundY - h;

  // Rura doprowadzajaca
  ctx.fillStyle = '#232836';
  ctx.fillRect(x + (flip ? -6 : w - 2), groundY - 14, 8, 14);

  // Obudowa
  ctx.fillStyle = '#222630';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#333A4A';
  ctx.fillRect(x, y, w, 4);
  ctx.strokeStyle = '#4B5563';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, w, h);

  // Pasek ostrzegawczy na dole skrzynki
  drawHazardStripesNoClip(ctx, x + 2, groundY - 5, w - 4, 4, true);

  // Manometr
  ctx.fillStyle = '#0D1016';
  ctx.beginPath();
  ctx.arc(x + (flip ? 18 : 10), y + 10, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.strokeStyle = '#FF8A00';
  ctx.beginPath();
  ctx.moveTo(x + (flip ? 18 : 10), y + 10);
  ctx.lineTo(x + (flip ? 18 : 10) + 2.4 * dir, y + 8);
  ctx.stroke();

  // Kolo zaworu
  const wx = x + (flip ? 8 : 20);
  const wy = y + 12;
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(wx, wy, 4.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(wx - 4.5, wy); ctx.lineTo(wx + 4.5, wy);
  ctx.moveTo(wx, wy - 4.5); ctx.lineTo(wx, wy + 4.5);
  ctx.stroke();

  ctx.restore();
}

/**
 * Niekolizyjne rury odpowietrzajace na krawedzi platformy
 */
export function drawVentPipeProp(ctx, x, groundY, height = 42) {
  ctx.save();
  const topY = groundY - height;

  // Podstawa kolnierzowa
  ctx.fillStyle = '#2B3140';
  ctx.fillRect(x - 12, groundY - 6, 24, 6);

  // Glowny pion
  ctx.fillStyle = '#1E222D';
  ctx.fillRect(x - 6, topY, 12, height - 6);
  ctx.fillStyle = '#384052';
  ctx.fillRect(x - 5, topY, 4, height - 6);
  ctx.strokeStyle = '#101218';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x - 6, topY, 12, height - 6);

  // Obejmy wzmacniajace
  ctx.fillStyle = '#4A5468';
  ctx.fillRect(x - 8, topY + 12, 16, 4);
  ctx.fillRect(x - 8, groundY - 18, 16, 4);

  // Kaptur wylotowy nadpalony
  ctx.fillStyle = '#262B38';
  ctx.fillRect(x - 9, topY - 4, 18, 6);
  ctx.fillStyle = '#FF7A18';
  ctx.fillRect(x - 6, topY + 1, 12, 1.5);

  ctx.restore();
}

/**
 * Tabliczka sektorowa "04" (Industrial Hazard)
 */
export function drawSector04Sign(ctx, x, y, code = '04') {
  ctx.save();
  const w = 34;
  const h = 22;

  // Wsporniki
  ctx.fillStyle = '#181B24';
  ctx.fillRect(x + 4, y + h, 3, 12);
  ctx.fillRect(x + w - 7, y + h, 3, 12);

  // Tlo tabliczki
  ctx.fillStyle = '#141720';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#FF8A00';
  ctx.fillRect(x, y, w, 4);
  ctx.strokeStyle = '#4A5368';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, x + w * 0.5, y + h * 0.62);

  ctx.restore();
}

/**
 * Niski slupek ostrzegawczy przy krawedzi spadku
 */
export function drawEdgeBollard(ctx, x, groundY) {
  ctx.save();
  ctx.fillStyle = '#1E222D';
  ctx.fillRect(x - 3, groundY - 22, 6, 22);
  ctx.fillStyle = '#FF8A00';
  ctx.fillRect(x - 3, groundY - 18, 6, 4);
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(x - 2, groundY - 24, 4, 3);
  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(x - 1, groundY - 23.5, 2, 1.5);
  ctx.restore();
}

/**
 * Ozdobna barierka techniczna na krawedzi stacji (niekolizyjna, w tle gracza)
 */
export function drawEdgeRailing(ctx, x, groundY, w, height = 22) {
  ctx.save();
  const topY = groundY - height;
  ctx.strokeStyle = '#525C72';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x, topY);
  ctx.lineTo(x + w, topY);
  ctx.stroke();

  ctx.strokeStyle = '#363E4F';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, topY + height * 0.48);
  ctx.lineTo(x + w, topY + height * 0.48);
  ctx.stroke();

  ctx.fillStyle = '#2B3242';
  const step = 44;
  for (let px = x; px <= x + w; px += step) {
    ctx.fillRect(px - 1.5, topY, 3, height);
  }
  ctx.fillRect(x + w - 1.5, topY, 3, height);
  ctx.restore();
}
