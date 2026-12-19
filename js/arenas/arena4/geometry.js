// =========================================================================
// ARENAS/ARENA4/GEOMETRY.JS - WARSTWA 2: ARCHITEKTURA BAZALTOWA I INDUSTRIALNA 2.5D
// Pre-renderowana RAZ do calderaCanvas (ZERO kosztu w petli draw())
// Ciemny bazalt (#151820 / #212530), popielate krawedzie (#636B7A),
// cieply rim-light (#FF7A18) od spodu, stalowe kratownice, kotwy i detale SEKTOR 04
// ZERO ctx.clip(), ZERO ctx.shadowBlur, ZERO ctx.filter, ZERO EMOJIS
// =========================================================================

import {
  drawHazardStripesNoClip,
  drawAshTopEdge,
  drawMagmaUndersideRim,
  drawHangingAnchorChain,
  drawValveBoxProp,
  drawVentPipeProp,
  drawSector04Sign,
  drawEdgeBollard,
  drawEdgeRailing
} from './props.js';

/**
 * Glowna funkcja pre-renderujaca cala architekture Obsidian Caldera w skali 1:1 (3800x1500).
 * Wypalana jednorazowo w calderaCanvas (1:1 desktop, 0.5x mobile).
 */
export function renderCalderaStructures(ctx) {
  if (!ctx) return;

  ctx.save();

  // -------------------------------------------------------------------------
  // 1. MONUMENTALNE KOLUMNY OBSYDIANU (LEWA: 1120..1260, PRAWA: 1940..2080)
  // -------------------------------------------------------------------------
  drawBasaltColumnCluster(ctx, 1120, 420, 140, 1060, true, 1);
  drawBasaltColumnCluster(ctx, 1940, 420, 140, 1060, false, 2);

  // -------------------------------------------------------------------------
  // 2. DOLNE STACJE SKALNE I STALOWE (LEWA: 850..1120, PRAWA: 2080..2350, y: 1040)
  // -------------------------------------------------------------------------
  drawEdgeRailing(ctx, 862, 1040, 110, 22);
  drawVentPipeProp(ctx, 882, 1040, 44);
  drawValveBoxProp(ctx, 1076, 1040, true);
  drawSector04Sign(ctx, 898, 998, '04');
  drawEdgeBollard(ctx, 858, 1040);
  drawIndustrialStagingDeck(ctx, 850, 1040, 270, 30, true);

  drawEdgeRailing(ctx, 2226, 1040, 110, 22);
  drawVentPipeProp(ctx, 2318, 1040, 48);
  drawValveBoxProp(ctx, 2098, 1040, false);
  drawSector04Sign(ctx, 2116, 1004, '04');
  drawEdgeBollard(ctx, 2342, 1040);
  drawIndustrialStagingDeck(ctx, 2080, 1040, 270, 30, false);

  // -------------------------------------------------------------------------
  // 3. FLANKI: CIEZKIE RAMPY BAZALTOWE ZE STALOWA KRATOWNICA I LANCBUCHAMI
  // -------------------------------------------------------------------------
  drawEngineeredBasaltRamp(ctx, 150, 600, 850, 1040, 36, true);
  drawEdgeRailing(ctx, 50, 600, 104, 22);
  drawVentPipeProp(ctx, 64, 600, 40);
  drawEdgeBollard(ctx, 188, 600);
  drawIndustrialStagingDeck(ctx, 40, 600, 160, 28, true);

  drawEngineeredBasaltRamp(ctx, 2350, 1040, 3050, 600, 36, false);
  drawEdgeRailing(ctx, 3042, 600, 104, 22);
  drawVentPipeProp(ctx, 3132, 600, 42);
  drawEdgeBollard(ctx, 3012, 600);
  drawIndustrialStagingDeck(ctx, 3000, 600, 160, 28, false);

  // -------------------------------------------------------------------------
  // 4. WSPORNIKI KONSOLE ANKROWANE W KOLUMNACH OBSYDIANU
  // -------------------------------------------------------------------------
  drawCantileverSupportBracket(ctx, 1260, 568, 1368, 520);
  drawCantileverSupportBracket(ctx, 1940, 568, 1832, 520);
  drawCantileverSupportBracket(ctx, 1260, 976, 1408, 920);
  drawCantileverSupportBracket(ctx, 1940, 976, 1792, 920);

  // -------------------------------------------------------------------------
  // 5. PIONOWE KUTE LANCUCHY PODWIESZENIA I WIESZAKI
  // -------------------------------------------------------------------------
  drawVerticalForgedChain(ctx, 1412, 0, 520);
  drawVerticalForgedChain(ctx, 1600, 0, 520);
  drawVerticalForgedChain(ctx, 1788, 0, 520);

  drawVerticalHangerAssembly(ctx, 1464, 544, 920);
  drawVerticalHangerAssembly(ctx, 1736, 544, 920);

  // -------------------------------------------------------------------------
  // 6. CIEZKIE POMOSTY INDUSTRIALNE (STAL, KRATOWNICE, RIM-LIGHT, DETALE)
  // -------------------------------------------------------------------------
  drawHeavyIndustrialBridge(ctx, 1360, 520, 480, 24, true, '04-A');
  drawHeavyIndustrialBridge(ctx, 1400, 920, 400, 22, false, '04-B');

  // -------------------------------------------------------------------------
  // 7. TWARDE OSLONY TERENOWE (COVERS - 1:1 z CALDERA_PLATFORMS)
  // -------------------------------------------------------------------------
  drawVulcanResearchPod(ctx, 920, 975, 85, 65);
  drawFacetedObsidianMonolith(ctx, 1550, 470, 80, 50);
  drawRuggedSeismicStation(ctx, 2160, 985, 70, 55);

  ctx.restore();
}

/**
 * 1. Monumentalna wiazka kolumn bazaltowych o ostrych ciosach 2.5D
 *    Popielata gorna krawedz (#636B7A), bazalt (#151820 / #212530), rim-light od magmy
 */
export function drawBasaltColumnCluster(ctx, x, topY, w, h, isWest = true, crackSeed = 1) {
  ctx.save();

  const subColumns = [
    { xOff: 0.00, wRatio: 0.22, topDelta: isWest ? 22 : 10, baseCol: '#12151C', faceCol: '#191D26', hiCol: '#293040' },
    { xOff: 0.19, wRatio: 0.23, topDelta: isWest ? 4 : 18,  baseCol: '#151820', faceCol: '#1E232E', hiCol: '#31394C' },
    { xOff: 0.39, wRatio: 0.25, topDelta: 0,                baseCol: '#1B202B', faceCol: '#252B39', hiCol: '#3B445A' },
    { xOff: 0.61, wRatio: 0.21, topDelta: isWest ? 14 : 4,  baseCol: '#151820', faceCol: '#1E232E', hiCol: '#31394C' },
    { xOff: 0.79, wRatio: 0.21, topDelta: isWest ? 8 : 20,  baseCol: '#12151C', faceCol: '#191D26', hiCol: '#293040' }
  ];

  // A. Slupy bazaltowe z gradientem gora->dol (chlodny popiol -> ciemny obsydian -> zar przy magmie)
  for (let i = 0; i < subColumns.length; i++) {
    const col = subColumns[i];
    const cx = x + col.xOff * w;
    const cw = col.wRatio * w;
    const cy = topY + col.topDelta;
    const ch = h - col.topDelta;

    const grad = ctx.createLinearGradient(0, cy, 0, cy + ch);
    grad.addColorStop(0.00, col.hiCol);
    grad.addColorStop(0.10, col.faceCol);
    grad.addColorStop(0.56, col.baseCol);
    grad.addColorStop(0.84, '#0E1016');
    grad.addColorStop(0.95, '#33150E');
    grad.addColorStop(1.00, '#6B220E');

    ctx.fillStyle = grad;
    ctx.fillRect(cx, cy, cw, ch);

    // Jasniejsza lewa faseta ciosu (kierunek swiatla z gory-lewo)
    ctx.fillStyle = 'rgba(130, 145, 170, 0.08)';
    ctx.fillRect(cx, cy, cw * 0.48, ch * 0.78);

    // Gorna popielata krawedz stapania / szczytu
    ctx.fillStyle = '#4B5364';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + cw * 0.5, cy - 6);
    ctx.lineTo(cx + cw, cy);
    ctx.lineTo(cx + cw * 0.5, cy + 5);
    ctx.closePath();
    ctx.fill();
    drawAshTopEdge(ctx, cx + 1, cy, cx + cw - 1, cy, 2.4);

    // Pionowy grzbiet fasety
    ctx.strokeStyle = col.hiCol;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + cw * 0.5, cy + 5);
    ctx.lineTo(cx + cw * 0.5, cy + ch - 4);
    ctx.stroke();

    // Poprzeczne pekniecia chlodzenia bazaltu
    ctx.strokeStyle = '#0A0C11';
    ctx.lineWidth = 1.8;
    for (let py = cy + 52; py < cy + ch - 56; py += 60 + ((i * 19) % 28)) {
      ctx.beginPath();
      ctx.moveTo(cx + 1, py);
      ctx.lineTo(cx + cw * 0.5, py + 3);
      ctx.lineTo(cx + cw - 1, py - 1);
      ctx.stroke();

      // Delikatny odbity przeblysk popiolu pod peknieciem
      ctx.strokeStyle = 'rgba(99, 107, 122, 0.16)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(cx + 2, py + 2);
      ctx.lineTo(cx + cw * 0.5, py + 5);
      ctx.stroke();
      ctx.strokeStyle = '#0A0C11';
      ctx.lineWidth = 1.8;
    }
  }

  // B. Stalowe obejmy wzmacniajace i płyty kotwiace kolumne (klimat wulkaniczno-industrialny)
  for (const bandY of [topY + 145, topY + 512, topY + 760]) {
    ctx.fillStyle = '#1D222D';
    ctx.fillRect(x - 3, bandY, w + 6, 12);
    ctx.fillStyle = '#384152';
    ctx.fillRect(x - 3, bandY, w + 6, 3);
    ctx.fillStyle = '#0D1016';
    ctx.fillRect(x - 3, bandY + 9, w + 6, 3);
    ctx.fillStyle = '#8F98A8';
    for (let rx = x + 10; rx < x + w - 8; rx += 22) {
      ctx.fillRect(rx, bandY + 4, 3, 3);
    }
  }

  // C. Cieply rim-light od spodu i bokow narazonych na jezioro magmy
  drawMagmaUndersideRim(ctx, x + 2, topY + h - 88, x + 2, topY + h - 2, 0.58);
  drawMagmaUndersideRim(ctx, x + w - 2, topY + h - 88, x + w - 2, topY + h - 2, 0.58);
  if (isWest) {
    drawMagmaUndersideRim(ctx, x + w - 2, topY + 60, x + w - 2, topY + h - 90, 0.24);
  } else {
    drawMagmaUndersideRim(ctx, x + 2, topY + 60, x + 2, topY + h - 90, 0.24);
  }

  // D. Pekniecia z zarem wewnatrz bazaltu (dopasowane do krawedzi kolumny)
  drawIntegratedMagmaFissure(ctx, x, topY, w, h, crackSeed);

  ctx.restore();
}

/**
 * 2. Organiczne pekniecia termiczne wewnatrz blokow bazaltowych
 */
export function drawIntegratedMagmaFissure(ctx, x, topY, w, h, seed = 1) {
  ctx.save();
  const isLeft = (seed === 1);
  const bx = isLeft ? (x + w * 0.42) : (x + w * 0.58);

  const main = isLeft ? [
    [bx, topY + 90], [bx + 7, topY + 195], [bx - 6, topY + 325],
    [bx + 11, topY + 465], [bx + 3, topY + 600], [bx - 7, topY + 740],
    [bx + 9, topY + 875], [bx - 2, topY + Math.min(h - 40, 1005)]
  ] : [
    [bx, topY + 85], [bx - 8, topY + 205], [bx + 6, topY + 340],
    [bx - 10, topY + 475], [bx + 7, topY + 615], [bx - 4, topY + 755],
    [bx + 9, topY + 885], [bx, topY + Math.min(h - 40, 1015)]
  ];

  const branches = isLeft ? [
    [main[2], [main[2][0] + 18, main[2][1] + 34], [main[2][0] + 24, main[2][1] + 56]],
    [main[4], [main[4][0] - 16, main[4][1] + 32], [main[4][0] - 24, main[4][1] + 54]]
  ] : [
    [main[2], [main[2][0] - 18, main[2][1] + 36], [main[2][0] - 26, main[2][1] + 58]],
    [main[4], [main[4][0] + 16, main[4][1] + 30], [main[4][0] + 22, main[4][1] + 50]]
  ];

  ctx.lineCap = 'round';
  ctx.lineJoin = 'bevel';

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(main[0][0], main[0][1]);
    for (let i = 1; i < main.length; i++) ctx.lineTo(main[i][0], main[i][1]);
    for (let b = 0; b < branches.length; b++) {
      const br = branches[b];
      ctx.moveTo(br[0][0], br[0][1]);
      for (let k = 1; k < br.length; k++) ctx.lineTo(br[k][0], br[k][1]);
    }
    ctx.stroke();
  };

  ctx.strokeStyle = '#070404';
  ctx.lineWidth = 10;
  trace();

  ctx.strokeStyle = 'rgba(255, 106, 0, 0.36)';
  ctx.lineWidth = 6.5;
  trace();

  ctx.strokeStyle = '#FF7A18';
  ctx.lineWidth = 2.6;
  trace();

  ctx.strokeStyle = '#FFD15C';
  ctx.lineWidth = 1.0;
  trace();

  ctx.restore();
}

/**
 * 3. Rampa bazaltowo-stalowa 2.5D z popielata krawedzia, kratownica, lancuchami i rim-light
 */
export function drawEngineeredBasaltRamp(ctx, x1, y1, x2, y2, thickness = 36, isWest = true) {
  ctx.save();
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);

  // A. Ciezka bazaltowa podbudowa z bocznym cieniem 2.5D
  ctx.fillStyle = '#12151C';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x2, y2 + thickness + 18);
  ctx.lineTo(x1, y1 + thickness + 18);
  ctx.closePath();
  ctx.fill();

  // Dolne cieple rozswietlenie krawedzi od magmy
  drawMagmaUndersideRim(ctx, x1 + 4, y1 + thickness + 17, x2 - 4, y2 + thickness + 17, 0.68);

  // B. Stalowe kratownicowe podpory i zwisajace lancuchy pod rampa
  const pylons = 5;
  for (let i = 1; i < pylons; i++) {
    const t = i / pylons;
    const px = x1 + dx * t;
    const py = y1 + dy * t + thickness + 14;
    const strutH = 44 + ((i % 2) * 16);

    ctx.fillStyle = '#1B202B';
    ctx.fillRect(px - 6, py, 12, strutH);
    ctx.strokeStyle = '#384152';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(px - 6, py, 12, strutH);

    // Zastrzaly krzyzulcowe
    ctx.strokeStyle = '#2B3344';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(px - 18, py + 2);
    ctx.lineTo(px + 18, py + 34);
    ctx.moveTo(px + 18, py + 2);
    ctx.lineTo(px - 18, py + 34);
    ctx.stroke();

    if (i === 2 || i === 4) {
      drawHangingAnchorChain(ctx, px + (isWest ? 18 : -18), py + 2, 68);
    }
  }

  // C. Nadpalona stalowa plyta pomostu
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(ang);

  const deckGrad = ctx.createLinearGradient(0, 0, 0, thickness);
  deckGrad.addColorStop(0.00, '#3B4354');
  deckGrad.addColorStop(0.24, '#242936');
  deckGrad.addColorStop(0.84, '#151821');
  deckGrad.addColorStop(1.00, '#0D0F16');
  ctx.fillStyle = deckGrad;
  ctx.fillRect(0, 0, len, thickness);

  // Stopnie antyposlizgowe
  ctx.strokeStyle = '#0D1016';
  ctx.lineWidth = 2.2;
  for (let sx = 16; sx < len - 16; sx += 20) {
    ctx.beginPath();
    ctx.moveTo(sx, 2);
    ctx.lineTo(sx + 6, thickness * 0.68);
    ctx.stroke();
  }

  // Wytarte pasy ostrzegawcze (bez ctx.clip!)
  drawHazardStripesNoClip(ctx, 8, 3, 66, 5, true);
  drawHazardStripesNoClip(ctx, len - 74, 3, 66, 5, true);

  // Nity konstrukcyjne
  ctx.fillStyle = '#8F98A8';
  for (let sx = 24; sx < len - 24; sx += 38) {
    ctx.fillRect(sx - 1.5, thickness * 0.74, 3, 3);
  }

  // Barierka w tle ramp
  const railH = -20;
  ctx.strokeStyle = '#525C72';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(0, railH);
  ctx.lineTo(len, railH);
  ctx.stroke();

  ctx.fillStyle = '#363E4F';
  for (let sx = 32; sx <= len - 32; sx += 72) {
    ctx.fillRect(sx - 1.5, railH, 3, -railH);
  }

  // Wyrazna popielata krawedz stapania
  drawAshTopEdge(ctx, 0, 0, len, 0, 3.0);

  ctx.restore();
  ctx.restore();
}

/**
 * 4. Platformy stacji technologicznych (dolne i gorne polki)
 */
export function drawIndustrialStagingDeck(ctx, x, y, w, h, isWest = true) {
  ctx.save();

  // Masywny blok stalowo-bazaltowy 2.5D
  const grad = ctx.createLinearGradient(0, y, 0, y + h + 18);
  grad.addColorStop(0.00, '#363E4F');
  grad.addColorStop(0.22, '#212530');
  grad.addColorStop(0.82, '#141720');
  grad.addColorStop(1.00, '#0C0E14');
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - (isWest ? 16 : 0), y + h + 16);
  ctx.lineTo(x + (isWest ? 0 : 16), y + h + 16);
  ctx.closePath();
  ctx.fill();

  // Pionowe zebra wzmacniajace pod pokladem
  ctx.fillStyle = '#151821';
  for (let rx = x + 26; rx < x + w - 26; rx += 42) {
    ctx.fillRect(rx, y + 6, 8, h + 6);
    ctx.fillStyle = '#2B3242';
    ctx.fillRect(rx, y + 6, 2, h + 6);
    ctx.fillStyle = '#151821';
  }

  // Wytarte pasy ostrzegawcze na krawedziach
  drawHazardStripesNoClip(ctx, x + 8, y + 3, 46, 5, true);
  drawHazardStripesNoClip(ctx, x + w - 54, y + 3, 46, 5, true);

  // Nity czolowe
  ctx.fillStyle = '#94A3B8';
  for (let px = x + 18; px < x + w - 18; px += 30) {
    ctx.fillRect(px - 1.5, y + 12, 3, 3);
  }

  // Wyrazna popielata gorna krawedz stapania
  drawAshTopEdge(ctx, x, y, x + w, y, 3.2);

  // Cieply rim-light od spodu (od jeziora magmy)
  drawMagmaUndersideRim(ctx, x + (isWest ? 2 : 16), y + h + 15, x + w - (isWest ? 16 : 2), y + h + 15, 0.72);

  // Zwisajacy lancuch kotwiący pod polka
  drawHangingAnchorChain(ctx, isWest ? x + 52 : x + w - 52, y + h + 12, 62);

  ctx.restore();
}

/**
 * 5. Pionowe kute lancuchy podwieszajace gorny most
 */
export function drawVerticalForgedChain(ctx, x, startY, endY) {
  ctx.save();
  ctx.fillStyle = '#1B202B';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.8;
  ctx.fillRect(x - 14, startY, 28, 20);
  ctx.strokeRect(x - 14, startY, 28, 20);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(x - 2, startY + 8, 4, 4);

  const linkH = 15;
  for (let y = startY + 20; y < endY - 30; y += linkH) {
    const isFront = (Math.floor(y / linkH) % 2 === 0);
    if (isFront) {
      ctx.fillStyle = '#2B3242';
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x, y + linkH * 0.5, 4.2, linkH * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0D1016';
      ctx.beginPath();
      ctx.ellipse(x, y + linkH * 0.5, 1.8, linkH * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#394154';
      ctx.fillRect(x - 2.2, y + 2, 4.4, linkH - 4);
      ctx.fillStyle = '#8F98A8';
      ctx.fillRect(x - 0.8, y + 3, 1.5, linkH - 6);
    }
  }

  drawHeavyTurnbuckle(ctx, x, endY - 28);
  ctx.restore();
}

export function drawVerticalHangerAssembly(ctx, x, startY, endY) {
  ctx.save();
  ctx.fillStyle = '#2B3242';
  ctx.fillRect(x - 3, startY, 6, endY - startY);
  ctx.fillStyle = '#64748B';
  ctx.fillRect(x - 1.5, startY, 1.5, endY - startY);

  const midY = (startY + endY) * 0.5;
  ctx.fillStyle = '#191E29';
  ctx.fillRect(x - 7, midY - 14, 14, 28);
  ctx.strokeStyle = '#8F98A8';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x - 7, midY - 14, 14, 28);
  ctx.fillStyle = '#FF8A00';
  ctx.fillRect(x - 4, midY - 2, 8, 4);
  ctx.restore();
}

export function drawHeavyTurnbuckle(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = '#191E29';
  ctx.fillRect(x - 9, y, 18, 26);
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x - 9, y, 18, 26);
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(x - 3, y + 6, 6, 14);
  ctx.fillStyle = '#FF8A00';
  ctx.fillRect(x + 5, y + 10, 3, 6);
  ctx.restore();
}

export function drawCantileverSupportBracket(ctx, colX, colY, deckX, deckY) {
  ctx.save();
  ctx.strokeStyle = '#262D3B';
  ctx.lineWidth = 8.0;
  ctx.beginPath();
  ctx.moveTo(colX, colY);
  ctx.lineTo(deckX, deckY + 14);
  ctx.stroke();

  ctx.strokeStyle = '#4B5568';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(colX, colY);
  ctx.lineTo(deckX, deckY + 10);
  ctx.stroke();

  // Dolny rim-light na wsporniku
  drawMagmaUndersideRim(ctx, colX, colY + 4, deckX, deckY + 18, 0.36);

  ctx.fillStyle = '#191E29';
  ctx.fillRect(colX - 5, colY - 14, 10, 28);
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(colX - 5, colY - 14, 10, 28);
  ctx.restore();
}

/**
 * 6. Ciezki pomost przemyslowy z kratownica, nitami, barierka, znakiem sektora i rim-light
 */
export function drawHeavyIndustrialBridge(ctx, x, y, w, h, hasRailings = true, sectorCode = '04') {
  ctx.save();

  if (hasRailings) {
    drawEdgeRailing(ctx, x + 8, y, w - 16, 24);
    drawSector04Sign(ctx, x + w * 0.5 - 17, y - 34, sectorCode);
  } else {
    drawEdgeRailing(ctx, x + 12, y, 76, 18);
    drawEdgeRailing(ctx, x + w - 88, y, 76, 18);
  }

  // Dwuteownik nosny
  const beamGrad = ctx.createLinearGradient(0, y, 0, y + h);
  beamGrad.addColorStop(0.00, '#444E61');
  beamGrad.addColorStop(0.24, '#262C3A');
  beamGrad.addColorStop(0.84, '#141720');
  beamGrad.addColorStop(1.00, '#0C0E14');
  ctx.fillStyle = beamGrad;
  ctx.fillRect(x, y, w, h);

  // Diagonalna kratownica wewnatrz dzwigara
  ctx.strokeStyle = '#12151D';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  for (let gx = x + 6; gx < x + w - 22; gx += 24) {
    ctx.moveTo(gx, y + h - 4);
    ctx.lineTo(gx + 12, y + 4);
    ctx.lineTo(gx + 24, y + h - 4);
  }
  ctx.stroke();

  // Pionowe zebra wzmacniajace z nitami
  for (let bx = x + 28; bx < x + w - 20; bx += 48) {
    ctx.fillStyle = '#1A1F29';
    ctx.fillRect(bx, y + 3, 6, h - 6);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(bx + 1.5, y + 5, 3, 3);
    ctx.fillRect(bx + 1.5, y + h - 8, 3, 3);
  }

  // Wytarte pasy ostrzegawcze na obu koncach
  drawHazardStripesNoClip(ctx, x + 6, y + 2, 52, 5, true);
  drawHazardStripesNoClip(ctx, x + w - 58, y + 2, 52, 5, true);

  // Wyrazna popielata krawedz stapania
  drawAshTopEdge(ctx, x, y, x + w, y, 3.0);

  // Cieply pomaranczowy rim-light pod pomostem
  drawMagmaUndersideRim(ctx, x + 2, y + h, x + w - 2, y + h, 0.70);

  // Krotkie luzne lancuchy serwisowe na koncach
  if (!hasRailings) {
    drawHangingAnchorChain(ctx, x + 26, y + h, 46);
    drawHangingAnchorChain(ctx, x + w - 26, y + h, 52);
  }

  ctx.restore();
}

export function drawHazardStripesPattern(ctx, x, y, w, h) {
  drawHazardStripesNoClip(ctx, x, y, w, h, true);
}

/**
 * 7A. Kontener Vulcan-01 (zuzyta stal, popiol u gory, zar u dolu)
 */
export function drawVulcanResearchPod(ctx, x, y, w, h) {
  ctx.save();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0.00, '#6B221D');
  grad.addColorStop(0.45, '#471816');
  grad.addColorStop(1.00, '#220C0B');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = '#993326';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(x, y, w, h);

  // Tloczone zebra
  for (let cx = x + 14; cx < x + w - 10; cx += 15) {
    ctx.fillStyle = '#1C0908';
    ctx.fillRect(cx, y + 6, 3, h - 12);
    ctx.fillStyle = '#8C2F26';
    ctx.fillRect(cx + 3, y + 6, 1.5, h - 12);
  }

  // Wrota pancerne
  ctx.fillStyle = '#1B202B';
  ctx.fillRect(x + 9, y + 12, 24, h - 20);
  ctx.strokeStyle = '#525C72';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x + 9, y + 12, 24, h - 20);
  ctx.fillStyle = '#8F98A8';
  ctx.beginPath();
  ctx.arc(x + 21, y + h * 0.56, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Etykieta V-04
  ctx.fillStyle = '#0D1016';
  ctx.fillRect(x + 38, y + 10, 40, 13);
  ctx.fillStyle = '#FF8A00';
  ctx.fillRect(x + 38, y + 10, 40, 2);
  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 7.5px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('VLC-04', x + 58, y + 19);

  drawAshTopEdge(ctx, x, y, x + w, y, 2.8);
  drawMagmaUndersideRim(ctx, x + 2, y + h - 1, x + w - 2, y + h - 1, 0.45);
  ctx.restore();
}

/**
 * 7B. Fasetowany glaz obsydianowy na gornym moscie
 */
export function drawFacetedObsidianMonolith(ctx, x, y, w, h) {
  ctx.save();
  const pts = [
    [x, y + h],
    [x + 7, y + h * 0.34],
    [x + w * 0.36, y],
    [x + w * 0.72, y + 5],
    [x + w, y + h * 0.40],
    [x + w - 7, y + h]
  ];

  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();

  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0.00, '#363E4F');
  grad.addColorStop(0.45, '#1D222D');
  grad.addColorStop(1.00, '#0D1016');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = '#525C72';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Faseta jasna popiol
  ctx.fillStyle = 'rgba(130, 144, 168, 0.16)';
  ctx.beginPath();
  ctx.moveTo(pts[1][0], pts[1][1]);
  ctx.lineTo(pts[2][0], pts[2][1]);
  ctx.lineTo(x + w * 0.50, y + h * 0.62);
  ctx.lineTo(pts[0][0], pts[0][1]);
  ctx.closePath();
  ctx.fill();

  // Popielaty grzbiet gorny
  drawAshTopEdge(ctx, pts[2][0], pts[2][1], pts[3][0], pts[3][1], 2.4);

  // Zarzaca szczelina
  ctx.strokeStyle = '#FF7A18';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.48, y + 14);
  ctx.lineTo(x + w * 0.55, y + 28);
  ctx.lineTo(x + w * 0.66, y + 44);
  ctx.stroke();

  ctx.restore();
}

/**
 * 7C. Aparatura sejsmiczna (bursztynowo-stalowa skrzynia)
 */
export function drawRuggedSeismicStation(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = '#5C2C0E';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#7C3A10';
  ctx.fillRect(x, y, w, 6);
  ctx.strokeStyle = '#B45309';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(x, y, w, h);

  // Narozniki gumowe
  ctx.fillStyle = '#151820';
  for (const [cx, cy] of [[x, y], [x + w - 8, y], [x, y + h - 8], [x + w - 8, y + h - 8]]) {
    ctx.fillRect(cx, cy, 8, 8);
  }

  // Ekran sejsmografu
  ctx.fillStyle = '#0D1016';
  ctx.fillRect(x + 10, y + 10, w - 20, 18);
  ctx.strokeStyle = '#384152';
  ctx.lineWidth = 1.0;
  ctx.strokeRect(x + 10, y + 10, w - 20, 18);

  ctx.strokeStyle = '#22C55E';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let px = x + 12; px < x + w - 12; px += 3) {
    const sy = y + 19 + Math.sin((px - x) * 0.52) * 4;
    if (px === x + 12) ctx.moveTo(px, sy);
    else ctx.lineTo(px, sy);
  }
  ctx.stroke();

  drawHazardStripesNoClip(ctx, x + 10, y + h - 10, w - 20, 5, true);
  drawAshTopEdge(ctx, x, y, x + w, y, 2.6);
  drawMagmaUndersideRim(ctx, x + 2, y + h - 1, x + w - 2, y + h - 1, 0.45);
  ctx.restore();
}
