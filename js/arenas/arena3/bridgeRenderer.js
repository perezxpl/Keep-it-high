// =============================================================================
// ARENAS/ARENA3/BRIDGERENDERER.JS - Pylony 2.5D, tabliczki ostrzegawcze i most
// - Realistyczne, asymetryczne siodla stalowe i zniszczona kratownica mostu
// - Srodowiskowe tabliczki ostrzegawcze (zolto-czarne pasy + czerwona lampka)
//   na obu pylonach nad lustrem wody zamiast surowego napisu w rzece
// =============================================================================

import {
  animTime,
  ARENA_3_BRIDGE_BLOCKS,
  ARENA_3_BRIDGE_ROPES,
  ARENA_3_PYLONS
} from './state.js';

import {
  drawWeatheredTimberDeck,
  drawWeatheredTimberPost,
  drawWeatheredStoneMasonry
} from './weatheredAssets.js';

import {
  drawSplinteredWoodRubble,
  waterFoamEllipses
} from './rubbleRenderer.js';

import { getArena3BackdropSprites } from './backdrop.js';

let _cachedPylonLeftCanvas = null;
let _cachedPylonRightCanvas = null;
let _cachedHazardSignCanvas = null;

export function resetPylonsRenderCache() {
  _cachedPylonLeftCanvas = null;
  _cachedPylonRightCanvas = null;
  _cachedHazardSignCanvas = null;
}

/**
 * Pre-baked podniszczona zolto-czarna tabliczka ostrzegawcza (pasy hazardowe +
 * geometryczny trojkat ostrzegawczy + fala, ZERO emotikonow) montowana na kesonach pylonow.
 */
function ensureHazardSignSprite() {
  if (_cachedHazardSignCanvas || typeof document === 'undefined') return _cachedHazardSignCanvas;
  const w = 44;
  const h = 24;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  // Ciemna stalowa plyta z obrysem
  ctx.fillStyle = '#14191f';
  ctx.fillRect(0, 0, w, h);

  // Zolto-czarne pasy hazardowe u gory i u dolu (przygaszone nocne zolcie)
  ctx.fillStyle = '#c28d18';
  ctx.fillRect(2, 2, w - 4, 4);
  ctx.fillRect(2, h - 6, w - 4, 4);
  ctx.fillStyle = '#12161b';
  for (let sx = 4; sx < w - 4; sx += 8) {
    ctx.beginPath();
    ctx.moveTo(sx, 2);
    ctx.lineTo(sx + 4, 2);
    ctx.lineTo(sx + 2, 6);
    ctx.lineTo(sx - 2, 6);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(sx, h - 6);
    ctx.lineTo(sx + 4, h - 6);
    ctx.lineTo(sx + 2, h - 2);
    ctx.lineTo(sx - 2, h - 2);
    ctx.closePath();
    ctx.fill();
  }

  // Srodkowe pole z prostym geometrycznym znakiem ostrzegawczym (trojkat + linia fal)
  ctx.fillStyle = '#1b2229';
  ctx.fillRect(2, 6, w - 4, h - 12);

  // Trojkat ostrzegawczy po lewej
  ctx.strokeStyle = '#d49a1a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(11, 8);
  ctx.lineTo(16, 16);
  ctx.lineTo(6, 16);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#d49a1a';
  ctx.fillRect(10.3, 10.5, 1.4, 3.0);
  ctx.fillRect(10.3, 14.3, 1.4, 1.2);

  // Dwie geometryczne fale wody po prawej
  ctx.strokeStyle = '#6ec6dc';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(21, 11);
  ctx.quadraticCurveTo(25, 9, 29, 11);
  ctx.quadraticCurveTo(33, 13, 37, 11);
  ctx.moveTo(21, 14.8);
  ctx.quadraticCurveTo(25, 12.8, 29, 14.8);
  ctx.quadraticCurveTo(33, 16.8, 37, 14.8);
  ctx.stroke();

  // Slady rdzy i zadrapan + nity w rogach
  ctx.fillStyle = 'rgba(142, 54, 16, 0.45)';
  ctx.fillRect(2, 2, 7, 5);
  ctx.fillRect(w - 10, h - 8, 8, 6);
  ctx.fillStyle = '#8fa9b8';
  ctx.fillRect(2, 2, 1.5, 1.5);
  ctx.fillRect(w - 3.5, 2, 1.5, 1.5);
  ctx.fillRect(2, h - 3.5, 1.5, 1.5);
  ctx.fillRect(w - 3.5, h - 3.5, 1.5, 1.5);

  ctx.strokeStyle = '#070b0f';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(0.6, 0.6, w - 1.2, h - 1.2);

  _cachedHazardSignCanvas = c;
  return c;
}

/**
 * Rysuje srodowiskowy zestaw ostrzegawczy (tabliczka + pulsujaca czerwona lampka)
 * bezposrednio na kamiennym kesonie pylonu tuz nad lustrem wody.
 */
function drawPylonWaterHazardBeacon(ctx, px, pylonKey) {
  const signY = 1244;
  const sign = ensureHazardSignSprite();
  if (sign) {
    ctx.drawImage(sign, px - 22, signY);
  }

  // Klosz malej czerwonej lampki ostrzegawczej obok tabliczki (od strony nurtu rzeki)
  const lampX = (pylonKey === 'left') ? (px + 25) : (px - 25);
  const lampY = signY + 12;
  ctx.fillStyle = '#1b2632';
  ctx.fillRect(lampX - 3, lampY - 4, 6, 8);
  ctx.strokeStyle = '#080e14';
  ctx.lineWidth = 1.0;
  ctx.strokeRect(lampX - 3, lampY - 4, 6, 8);

  const phase = (pylonKey === 'left') ? 0.0 : Math.PI;
  const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(animTime * 3.6 + phase));
  const sprites = getArena3BackdropSprites();
  if (sprites.redGlowSprite) {
    const sz = 18 + pulse * 10;
    ctx.save();
    ctx.globalAlpha = 0.34 + pulse * 0.50;
    ctx.drawImage(sprites.redGlowSprite, lampX - sz * 0.5, lampY - sz * 0.5, sz, sz);
    ctx.restore();
  }
  ctx.fillStyle = pulse > 0.55 ? '#ff5a5a' : '#6e1414';
  ctx.beginPath();
  ctx.arc(lampX, lampY, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawPylonSignalLamp(ctx, px, pylonTopY, pylonKey) {
  const lampY = pylonTopY - 22;
  ctx.fillStyle = '#1b2836';
  ctx.fillRect(px - 6, pylonTopY - 18, 12, 5);
  ctx.fillStyle = '#2f4357';
  ctx.fillRect(px - 4, lampY - 2, 8, 6);
  ctx.strokeStyle = '#091018';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(px - 4, lampY - 2, 8, 6);

  const phase = pylonKey === 'left' ? 0.0 : Math.PI * 0.85;
  const pulse = 0.40 + 0.60 * (0.5 + 0.5 * Math.sin(animTime * 2.8 + phase));
  const sprites = getArena3BackdropSprites();
  if (sprites.amberGlowSprite) {
    const sz = 24 + pulse * 10;
    ctx.save();
    ctx.globalAlpha = 0.55 + pulse * 0.40;
    ctx.drawImage(sprites.amberGlowSprite, px - sz * 0.5, lampY - sz * 0.5, sz, sz);
    ctx.restore();
  }
  ctx.fillStyle = pulse > 0.65 ? '#ffd68a' : '#ff8a00';
  ctx.beginPath();
  ctx.arc(px, lampY, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Rysuje realistyczny, asymetryczny szczyt zniszczonego kamiennego pylonu:
 * masywne zardzewiale siodlo stalowe przykrecone do kamienia + nieregularnie
 * strzaskane belki nosne ze slojami, wygiety stalowy wspornik i zwisajace pnacza.
 * (Koniec kreskowkowych spiczastych brazowych zebow!)
 */
function drawDestroyedPylonCrown(ctx, px, caissonTopY, isLeft) {
  ctx.save();

  // 1. Masywna stalowa plyta kotwiaca / siodlo mostowe przykrecone do korony kesonu
  ctx.fillStyle = '#1c2a36';
  ctx.fillRect(px - 32, caissonTopY - 8, 64, 12);
  ctx.fillStyle = 'rgba(164, 220, 236, 0.24)';
  ctx.fillRect(px - 31, caissonTopY - 7, 62, 2);
  ctx.strokeStyle = '#081017';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(px - 32, caissonTopY - 8, 64, 12);

  // Scinane sruby kotwiace i zacieki rdzy splywajace po kamieniu
  ctx.fillStyle = '#92b9cc';
  ctx.fillRect(px - 27, caissonTopY - 5, 3, 4);
  ctx.fillRect(px - 11, caissonTopY - 5, 3, 4);
  ctx.fillRect(px + 8, caissonTopY - 5, 3, 4);
  ctx.fillRect(px + 24, caissonTopY - 5, 3, 4);
  ctx.fillStyle = 'rgba(154, 62, 16, 0.58)';
  ctx.fillRect(px - 27, caissonTopY + 4, 3.5, 11);
  ctx.fillRect(px + 8, caissonTopY + 4, 3.0, 9);
  ctx.fillRect(px + 23, caissonTopY + 4, 3.5, 14);

  // 2. Asymetryczne kute uchwyty / gniazda belek + strzaskane krotkie kikuty
  if (isLeft) {
    // Lewy pylon: lewy wspornik lekko wyzszy z ukosnym zlamaniem, prawy niemal wyrwany z gniazda
    // Lewa belka nosna (krotki, zroznicowany fragment ze slojami)
    ctx.fillStyle = '#331e10';
    ctx.beginPath();
    ctx.moveTo(px - 24, caissonTopY - 7);
    ctx.lineTo(px - 24, caissonTopY - 34);
    ctx.lineTo(px - 17, caissonTopY - 39);
    ctx.lineTo(px - 11, caissonTopY - 26);
    ctx.lineTo(px - 6, caissonTopY - 30);
    ctx.lineTo(px - 6, caissonTopY - 7);
    ctx.closePath();
    ctx.fill();

    // Sloje i jasne wlokna zlamania
    ctx.strokeStyle = '#0e0703';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(182, 146, 100, 0.52)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(px - 22, caissonTopY - 33);
    ctx.lineTo(px - 17, caissonTopY - 37);
    ctx.lineTo(px - 11, caissonTopY - 25);
    ctx.stroke();

    // Stalowy katownik obejmujacy zlamana belke + wygiety stalowy plaskownik po prawej
    ctx.fillStyle = '#253647';
    ctx.fillRect(px - 26, caissonTopY - 18, 22, 11);
    ctx.strokeStyle = '#091018';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(px - 26, caissonTopY - 18, 22, 11);
    ctx.fillStyle = '#9ec5d8';
    ctx.fillRect(px - 22, caissonTopY - 14, 2.5, 2.5);
    ctx.fillRect(px - 10, caissonTopY - 14, 2.5, 2.5);

    // Prawy wygiety stalowy uchwyt + bardzo niski odprysk drewna
    ctx.strokeStyle = '#2c3f52';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(px + 10, caissonTopY - 8);
    ctx.lineTo(px + 15, caissonTopY - 22);
    ctx.lineTo(px + 25, caissonTopY - 19);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(164, 222, 238, 0.40)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(px + 10, caissonTopY - 9);
    ctx.lineTo(px + 15, caissonTopY - 23);
    ctx.stroke();

    // Zwisajace pnacze i zerwana lina po lewej stronie korony
    ctx.strokeStyle = '#1b4722';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(px - 26, caissonTopY - 2);
    ctx.quadraticCurveTo(px - 34, caissonTopY + 24, px - 28, caissonTopY + 46);
    ctx.moveTo(px - 22, caissonTopY - 4);
    ctx.quadraticCurveTo(px - 18, caissonTopY + 18, px - 24, caissonTopY + 34);
    ctx.stroke();
  } else {
    // Prawy pylon: prawy wspornik z zachowanym zardzewialym jarzmem i ukosnym zastrzalem, lewy nisko strzaskany
    ctx.fillStyle = '#2d1a0d';
    ctx.beginPath();
    ctx.moveTo(px + 6, caissonTopY - 7);
    ctx.lineTo(px + 6, caissonTopY - 24);
    ctx.lineTo(px + 13, caissonTopY - 29);
    ctx.lineTo(px + 20, caissonTopY - 21);
    ctx.lineTo(px + 24, caissonTopY - 27);
    ctx.lineTo(px + 24, caissonTopY - 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0d0602';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Masywne zardzewiale jarzmo stalowe + przekrzywiony stalowy zastrzal kratownicy
    ctx.fillStyle = '#233344';
    ctx.fillRect(px + 4, caissonTopY - 17, 22, 10);
    ctx.strokeStyle = '#081018';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(px + 4, caissonTopY - 17, 22, 10);
    ctx.fillStyle = 'rgba(154, 62, 16, 0.52)';
    ctx.fillRect(px + 6, caissonTopY - 15, 10, 6);

    ctx.strokeStyle = '#2b3e50';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(px - 18, caissonTopY - 8);
    ctx.lineTo(px - 23, caissonTopY - 26);
    ctx.lineTo(px - 8, caissonTopY - 34);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(164, 222, 238, 0.38)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(px - 22, caissonTopY - 27);
    ctx.lineTo(px - 8, caissonTopY - 35);
    ctx.stroke();

    // Zwisajace pnacze i kępki mchu splywajace po prawej stronie korony
    ctx.strokeStyle = '#1b4722';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(px + 26, caissonTopY - 3);
    ctx.quadraticCurveTo(px + 34, caissonTopY + 26, px + 29, caissonTopY + 52);
    ctx.moveTo(px + 18, caissonTopY - 2);
    ctx.quadraticCurveTo(px + 24, caissonTopY + 18, px + 19, caissonTopY + 34);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Rysuje zroznicowana, asymetryczna kratownice zawalonego pylonu wpadajaca do rzeki:
 * nierowno polamane deski, wygiete stalowe katowniki z nitami, zwisajace liny/lancuchy
 * wchodzace pod wode i kepy mchu (koniec dwoch lustrzanych plaskich brazowych belek!).
 */
function drawCollapsedPylonTrussWreckage(ctx, px, caissonTopY, pylonTopY, p, isLeft) {
  const dropY = p.fallDropY || 0;
  // Asymetryczne przesuniecie i zanurzenie obu zawalonych pylonow w rzece
  const sinkExtra = p.collapsed ? (isLeft ? 22 : 14) : 0;
  const pivotX = px + (isLeft ? (dropY * 0.34 + 6) : (-dropY * 0.28 - 14));
  const pivotY = caissonTopY - 22 + dropY + sinkExtra;
  const towerLen = caissonTopY - pylonTopY;
  const asymTilt = p.collapsed ? (isLeft ? 0.14 : -0.22) : (isLeft ? 0.04 : -0.06);

  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(p.tiltAngle + asymTilt);

  // 1. Dwie nierowne, strzaskane belki nosne z wyraznym ciemnym obrysem i slojami
  const lenA = isLeft ? towerLen * 0.94 : towerLen * 0.82;
  const lenB = isLeft ? towerLen * 0.76 : towerLen * 0.96;

  // Belka A (lewa)
  ctx.fillStyle = '#2d1b0e';
  ctx.beginPath();
  ctx.moveTo(-23, -lenA);
  ctx.lineTo(-9, -lenA + 10);
  ctx.lineTo(-7, -22);
  ctx.lineTo(-14, -8);
  ctx.lineTo(-22, -26);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#0a0502';
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Belka B (prawa)
  ctx.fillStyle = '#24150a';
  ctx.beginPath();
  ctx.moveTo(7, -lenB + 6);
  ctx.lineTo(22, -lenB);
  ctx.lineTo(23, -18);
  ctx.lineTo(15, -30);
  ctx.lineTo(8, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sloje i jasne zadry na zlamanych krawedziach
  ctx.strokeStyle = 'rgba(176, 144, 102, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-18, -lenA + 4);
  ctx.lineTo(-16, -42);
  ctx.moveTo(14, -lenB + 8);
  ctx.lineTo(16, -38);
  ctx.stroke();

  // 2. Wygiete stalowe katowniki kratownicy z nitami i rdza (asymetryczne ukosy)
  ctx.strokeStyle = '#20303f';
  ctx.lineWidth = 5.2;
  ctx.beginPath();
  ctx.moveTo(-20, -lenA + 38);
  ctx.lineTo(20, -lenB + 95);
  ctx.moveTo(18, -lenB + 46);
  ctx.lineTo(-16, -lenA + 128);
  if (isLeft) {
    ctx.moveTo(-19, -lenA + 140);
    ctx.lineTo(14, -lenA + 188);
  } else {
    ctx.moveTo(20, -lenB + 126);
    ctx.lineTo(-14, -lenB + 178);
  }
  ctx.stroke();

  // Ksiezycowe krawedzie na stalowych katownikach + nity
  ctx.strokeStyle = 'rgba(164, 222, 238, 0.36)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-20, -lenA + 36);
  ctx.lineTo(20, -lenB + 93);
  ctx.stroke();

  // Polamane poprzeczne deski pomostu wbite w kratownice
  ctx.fillStyle = '#382211';
  ctx.strokeStyle = '#0b0502';
  ctx.lineWidth = 1.5;
  const plankOffsets = isLeft ? [-lenA + 62, -lenA + 112] : [-lenB + 54, -lenB + 132];
  for (let i = 0; i < plankOffsets.length; i++) {
    const py = plankOffsets[i];
    const pw = isLeft ? (52 - i * 8) : (48 + i * 6);
    ctx.fillRect(-pw * 0.5, py, pw, 9);
    ctx.strokeRect(-pw * 0.5, py, pw, 9);
    ctx.fillStyle = '#9ec5d8';
    ctx.fillRect(-pw * 0.5 + 4, py + 3, 2, 2);
    ctx.fillRect(pw * 0.5 - 6, py + 3, 2, 2);
    ctx.fillStyle = '#382211';
  }

  // Kepy mokrego mchu przyczepione do konstrukcji
  ctx.fillStyle = '#1e4e28';
  ctx.fillRect(-23, -lenA + 76, 12, 5);
  ctx.fillRect(10, -lenB + 108, 13, 5);

  // Zniszczone stalowe siodlo glowicy na koncu zawalonego pylonu (przekrzywione)
  const capY = -Math.max(lenA, lenB) - 10;
  ctx.fillStyle = '#1b2836';
  ctx.fillRect(-28, capY, 56, 13);
  ctx.strokeStyle = '#091018';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-28, capY, 56, 13);
  ctx.fillStyle = 'rgba(154, 62, 16, 0.52)';
  ctx.fillRect(-22, capY + 2, 16, 8);

  // Zwisajace zerwane liny i lancuchy wchodzace w glab wody
  ctx.strokeStyle = '#2d4052';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-20, capY + 12);
  ctx.quadraticCurveTo(-36, capY + 54, -44, capY + 96);
  ctx.moveTo(18, capY + 12);
  ctx.quadraticCurveTo(32, capY + 48, 42, capY + 86);
  ctx.stroke();

  ctx.restore();

  // Delikatna, zroznicowana piana wodna wylacznie w punkcie wejscia wraku w tafle (alpha 0.28-0.36)
  if (p.collapsed || pivotY >= 1260) {
    const waterImpactX = px + (isLeft ? 155 : -148);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(202, 240, 250, 0.34)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(waterImpactX - 48, 1303);
    ctx.quadraticCurveTo(waterImpactX, 1306, waterImpactX + 46, 1302);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(176, 232, 244, 0.22)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(waterImpactX - 30, 1307);
    ctx.lineTo(waterImpactX + 26, 1307);
    ctx.stroke();
    ctx.restore();
  }
}

function renderIntactPylonToBuffer(targetCtx, pylonKey, pylonTopY) {
  const p = ARENA_3_PYLONS[pylonKey];
  if (!p) return;
  const px = p.x;
  const caissonTopY = 1100;
  const caissonBottomY = 1395;
  const caissonW = 64;
  const caissonLeft = px - caissonW / 2;

  targetCtx.save();
  targetCtx.translate(-(px - 44), -820);

  drawWeatheredStoneMasonry(targetCtx, caissonLeft, caissonTopY, caissonW, caissonBottomY - caissonTopY, {
    courseHeight: 30,
    waterLineY: 1300,
    hasChamfer: true,
    hasCramps: true,
    seed: (pylonKey === 'left' ? 31 : 67),
    mossTop: true
  });

  // Stalowe opaski kotwiace keson z ksiezycowym blyskiem i zaciekami rdzy
  const bandsY = [1130, 1210, 1290, 1345];
  for (let i = 0; i < bandsY.length; i++) {
    const by = bandsY[i];
    const bh = i >= 2 ? 12 : 10;
    targetCtx.fillStyle = '#1b2836';
    targetCtx.fillRect(caissonLeft - 2, by, caissonW + 4, bh);
    targetCtx.fillStyle = 'rgba(164, 222, 238, 0.25)';
    targetCtx.fillRect(caissonLeft - 1, by + 1, caissonW + 2, 1.8);
    targetCtx.strokeStyle = '#091018';
    targetCtx.lineWidth = 1.4;
    targetCtx.strokeRect(caissonLeft - 2, by, caissonW + 4, bh);

    targetCtx.fillStyle = '#9ec5d8';
    targetCtx.fillRect(caissonLeft + 1, by + 3, 3, 4);
    targetCtx.fillRect(caissonLeft + caissonW - 4, by + 3, 3, 4);
    targetCtx.fillStyle = 'rgba(154, 62, 16, 0.52)';
    targetCtx.fillRect(caissonLeft + 1, by + bh, 3, 7);
    targetCtx.fillRect(caissonLeft + caissonW - 4, by + bh, 3, 7);
  }

  drawWeatheredTimberPost(targetCtx, px - 24, pylonTopY, 18, caissonTopY - pylonTopY, {
    bandInterval: 75,
    damageRatio: 0,
    seed: (pylonKey === 'left' ? 13 : 47)
  });
  drawWeatheredTimberPost(targetCtx, px + 6, pylonTopY, 18, caissonTopY - pylonTopY, {
    bandInterval: 75,
    damageRatio: 0,
    seed: (pylonKey === 'left' ? 27 : 59)
  });

  for (let crossY = pylonTopY + 40; crossY < caissonTopY - 20; crossY += 75) {
    targetCtx.strokeStyle = '#2d1a0b';
    targetCtx.lineWidth = 6.5;
    targetCtx.beginPath();
    targetCtx.moveTo(px - 20, crossY);
    targetCtx.lineTo(px + 20, crossY + 60);
    targetCtx.moveTo(px + 20, crossY);
    targetCtx.lineTo(px - 20, crossY + 60);
    targetCtx.stroke();

    targetCtx.strokeStyle = 'rgba(158, 220, 236, 0.32)';
    targetCtx.lineWidth = 1.1;
    targetCtx.beginPath();
    targetCtx.moveTo(px - 19, crossY - 1);
    targetCtx.lineTo(px + 19, crossY + 59);
    targetCtx.stroke();

    targetCtx.fillStyle = '#1f2d3c';
    targetCtx.fillRect(px - 26, crossY - 4, 52, 9);
    targetCtx.fillStyle = 'rgba(164, 222, 238, 0.24)';
    targetCtx.fillRect(px - 25, crossY - 3, 50, 1.5);
    targetCtx.strokeStyle = '#091018';
    targetCtx.lineWidth = 1.2;
    targetCtx.strokeRect(px - 26, crossY - 4, 52, 9);

    targetCtx.fillStyle = '#9ec5d8';
    targetCtx.fillRect(px - 24, crossY - 2, 3, 4);
    targetCtx.fillRect(px + 21, crossY - 2, 3, 4);
    targetCtx.fillRect(px - 2, crossY - 2, 4, 4);
  }

  targetCtx.fillStyle = '#1b2734';
  targetCtx.fillRect(px - 32, pylonTopY - 14, 64, 16);
  targetCtx.strokeStyle = '#091018';
  targetCtx.lineWidth = 2;
  targetCtx.strokeRect(px - 32, pylonTopY - 14, 64, 16);

  targetCtx.strokeStyle = 'rgba(176, 234, 248, 0.58)';
  targetCtx.lineWidth = 1.4;
  targetCtx.beginPath();
  targetCtx.moveTo(px - 31, pylonTopY - 13);
  targetCtx.lineTo(px + 31, pylonTopY - 13);
  targetCtx.stroke();

  targetCtx.fillStyle = '#3b4f64';
  targetCtx.beginPath();
  targetCtx.arc(px - 11, pylonTopY - 6, 7, 0, Math.PI * 2);
  targetCtx.arc(px + 11, pylonTopY - 6, 7, 0, Math.PI * 2);
  targetCtx.fill();
  targetCtx.strokeStyle = '#0a111a';
  targetCtx.lineWidth = 1.5;
  targetCtx.stroke();

  targetCtx.fillStyle = '#091018';
  targetCtx.beginPath();
  targetCtx.arc(px - 11, pylonTopY - 6, 3, 0, Math.PI * 2);
  targetCtx.arc(px + 11, pylonTopY - 6, 3, 0, Math.PI * 2);
  targetCtx.fill();

  targetCtx.restore();
}

export function drawBridgePylon(ctx, pylonKey, camL, camR, pylonTopY) {
  const p = ARENA_3_PYLONS[pylonKey];
  if (!p) return;
  const px = p.x;
  if (px + 95 < camL || px - 95 > camR) return;

  if (p.intact && p.hp === p.maxHp && typeof document !== 'undefined') {
    let pylonCanvas = (pylonKey === 'left') ? _cachedPylonLeftCanvas : _cachedPylonRightCanvas;
    if (!pylonCanvas) {
      pylonCanvas = document.createElement('canvas');
      pylonCanvas.width = 88;
      pylonCanvas.height = 585;
      const pCtx = pylonCanvas.getContext('2d');
      if (pCtx) {
        renderIntactPylonToBuffer(pCtx, pylonKey, pylonTopY);
      }
      if (pylonKey === 'left') _cachedPylonLeftCanvas = pylonCanvas;
      else _cachedPylonRightCanvas = pylonCanvas;
    }
    if (pylonCanvas) {
      ctx.drawImage(pylonCanvas, px - 44, 820);
      drawPylonSignalLamp(ctx, px, pylonTopY, pylonKey);
      drawPylonWaterHazardBeacon(ctx, px, pylonKey);
      return;
    }
  }

  ctx.save();
  const caissonTopY = 1100;
  const caissonBottomY = 1395;
  const caissonW = 64;
  const caissonLeft = px - caissonW / 2;
  const dmgRatio = p.intact ? (1 - (p.hp / p.maxHp)) : 0.85;

  drawWeatheredStoneMasonry(ctx, caissonLeft, caissonTopY, caissonW, caissonBottomY - caissonTopY, {
    courseHeight: 30,
    waterLineY: 1300,
    hasChamfer: true,
    hasCramps: true,
    damageRatio: dmgRatio,
    seed: (pylonKey === 'left' ? 31 : 67),
    mossTop: true
  });

  ctx.fillStyle = '#1b2836';
  ctx.fillRect(caissonLeft - 2, 1130, caissonW + 4, 10);
  ctx.fillRect(caissonLeft - 2, 1210, caissonW + 4, 10);
  ctx.fillRect(caissonLeft - 2, 1290, caissonW + 4, 12);
  ctx.fillRect(caissonLeft - 2, 1345, caissonW + 4, 12);

  ctx.strokeStyle = '#091018';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(caissonLeft - 2, 1130, caissonW + 4, 10);
  ctx.strokeRect(caissonLeft - 2, 1210, caissonW + 4, 10);

  ctx.fillStyle = '#9ec5d8';
  ctx.fillRect(caissonLeft + 1, 1133, 3, 4);
  ctx.fillRect(caissonLeft + caissonW - 4, 1133, 3, 4);
  ctx.fillRect(caissonLeft + 1, 1213, 3, 4);
  ctx.fillRect(caissonLeft + caissonW - 4, 1213, 3, 4);

  if (p.intact) {
    drawWeatheredTimberPost(ctx, px - 24, pylonTopY, 18, caissonTopY - pylonTopY, {
      bandInterval: 75,
      damageRatio: dmgRatio,
      seed: (pylonKey === 'left' ? 13 : 47)
    });
    drawWeatheredTimberPost(ctx, px + 6, pylonTopY, 18, caissonTopY - pylonTopY, {
      bandInterval: 75,
      damageRatio: dmgRatio,
      seed: (pylonKey === 'left' ? 27 : 59)
    });

    for (let crossY = pylonTopY + 40; crossY < caissonTopY - 20; crossY += 75) {
      ctx.strokeStyle = '#2d1a0b';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(px - 20, crossY);
      ctx.lineTo(px + 20, crossY + 60);
      ctx.moveTo(px + 20, crossY);
      ctx.lineTo(px - 20, crossY + 60);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(158, 220, 236, 0.32)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(px - 19, crossY - 1);
      ctx.lineTo(px + 19, crossY + 59);
      ctx.stroke();

      ctx.fillStyle = '#1f2d3c';
      ctx.fillRect(px - 26, crossY - 4, 52, 9);
      ctx.strokeStyle = '#091018';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(px - 26, crossY - 4, 52, 9);

      ctx.fillStyle = '#9ec5d8';
      ctx.fillRect(px - 24, crossY - 2, 3, 4);
      ctx.fillRect(px + 21, crossY - 2, 3, 4);
      ctx.fillRect(px - 2, crossY - 2, 4, 4);
    }

    if (p.hp < p.maxHp) {
      ctx.strokeStyle = 'rgba(186, 152, 102, 0.58)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(px - 14, 950);
      ctx.lineTo(px - 7, 990);
      ctx.lineTo(px - 13, 1040);
      ctx.stroke();

      ctx.strokeStyle = '#080402';
      ctx.lineWidth = 2.6 + dmgRatio * 1.4;
      ctx.beginPath();
      ctx.moveTo(px - 15, 950);
      ctx.lineTo(px - 8, 990);
      ctx.lineTo(px - 14, 1040);
      if (dmgRatio > 0.35) {
        ctx.moveTo(px + 12, 920);
        ctx.lineTo(px + 18, 970);
        ctx.lineTo(px + 10, 1020);
      }
      if (dmgRatio > 0.65) {
        ctx.moveTo(px - 22, 1060);
        ctx.lineTo(px + 18, 1082);
      }
      ctx.stroke();
    }

    ctx.fillStyle = '#1b2734';
    ctx.fillRect(px - 32, pylonTopY - 14, 64, 16);
    ctx.strokeStyle = '#091018';
    ctx.lineWidth = 2;
    ctx.strokeRect(px - 32, pylonTopY - 14, 64, 16);

    ctx.strokeStyle = 'rgba(176, 234, 248, 0.58)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px - 31, pylonTopY - 13);
    ctx.lineTo(px + 31, pylonTopY - 13);
    ctx.stroke();

    ctx.fillStyle = '#3b4f64';
    ctx.beginPath();
    ctx.arc(px - 11, pylonTopY - 6, 7, 0, Math.PI * 2);
    ctx.arc(px + 11, pylonTopY - 6, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0a111a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#091018';
    ctx.beginPath();
    ctx.arc(px - 11, pylonTopY - 6, 3, 0, Math.PI * 2);
    ctx.arc(px + 11, pylonTopY - 6, 3, 0, Math.PI * 2);
    ctx.fill();

    drawPylonSignalLamp(ctx, px, pylonTopY, pylonKey);
  } else {
    const isL = (pylonKey === 'left');
    drawDestroyedPylonCrown(ctx, px, caissonTopY, isL);
    drawCollapsedPylonTrussWreckage(ctx, px, caissonTopY, pylonTopY, p, isL);
  }

  // Tabliczka ostrzegawcza + pulsujaca czerwona lampka na kesonie (zawsze widoczna nad woda)
  drawPylonWaterHazardBeacon(ctx, px, pylonKey);

  ctx.restore();
}

export function drawAnchorCables(ctx, anchorLeftX, anchorRightX, pylonLeftX, pylonRightX, pylonTopY) {
  let leftRope = null;
  let rightRope = null;
  if (typeof ARENA_3_BRIDGE_ROPES !== 'undefined' && Array.isArray(ARENA_3_BRIDGE_ROPES)) {
    for (let i = 0; i < ARENA_3_BRIDGE_ROPES.length; i++) {
      const r = ARENA_3_BRIDGE_ROPES[i];
      if (r.side === 'left') leftRope = r;
      else if (r.side === 'right') rightRope = r;
    }
  }

  const isLeftIntact = ARENA_3_PYLONS.left.intact && (!leftRope || (leftRope.intact && !leftRope.broken));
  const isRightIntact = ARENA_3_PYLONS.right.intact && (!rightRope || (rightRope.intact && !rightRope.broken));

  if (!isLeftIntact && !isRightIntact) {
    return;
  }

  ctx.save();
  const anchorCableY = 1154;

  ctx.strokeStyle = '#182430';
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  if (isLeftIntact) {
    ctx.moveTo(pylonLeftX, pylonTopY - 6);
    ctx.lineTo(anchorLeftX, anchorCableY);
  }
  if (isRightIntact) {
    ctx.moveTo(pylonRightX, pylonTopY - 6);
    ctx.lineTo(anchorRightX, anchorCableY);
  }
  ctx.stroke();

  ctx.strokeStyle = '#36485a';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  if (isLeftIntact) {
    ctx.moveTo(pylonLeftX, pylonTopY - 6);
    ctx.lineTo(anchorLeftX, anchorCableY);
  }
  if (isRightIntact) {
    ctx.moveTo(pylonRightX, pylonTopY - 6);
    ctx.lineTo(anchorRightX, anchorCableY);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(176, 232, 246, 0.44)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  if (isLeftIntact) {
    ctx.moveTo(pylonLeftX - 1, pylonTopY - 7.5);
    ctx.lineTo(anchorLeftX - 1, anchorCableY - 1.5);
  }
  if (isRightIntact) {
    ctx.moveTo(pylonRightX + 1, pylonTopY - 7.5);
    ctx.lineTo(anchorRightX + 1, anchorCableY - 1.5);
  }
  ctx.stroke();
  ctx.restore();
}

function addRectPath(ctx, x, y, w, h) {
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
}

export function drawBridgeMainCables(ctx, camL, camR, pylonLeftX, pylonRightX, pylonTopY) {
  const bridgeX1 = 1750;
  const bridgeX2 = 2650;
  if (bridgeX2 + 80 < camL || bridgeX1 - 80 > camR) return;

  ctx.save();

  const totalBlocks = ARENA_3_BRIDGE_BLOCKS.length;
  let intactBlockCount = 0;
  for (let i = 0; i < totalBlocks; i++) {
    if (ARENA_3_BRIDGE_BLOCKS[i].intact) intactBlockCount++;
  }
  const destroyedRatio = 1 - (intactBlockCount / (totalBlocks || 1));
  const leftPylonIntact = !!ARENA_3_PYLONS.left.intact;
  const rightPylonIntact = !!ARENA_3_PYLONS.right.intact;

  if (!leftPylonIntact && !rightPylonIntact) {
    ctx.restore();
    return;
  }

  if (leftPylonIntact && !rightPylonIntact) {
    ctx.strokeStyle = '#1c2a38';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(pylonLeftX, pylonTopY - 6);
    ctx.quadraticCurveTo(pylonLeftX + 25, 1150, pylonLeftX + 50, 1310);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(154, 212, 228, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pylonLeftX - 1, pylonTopY - 7);
    ctx.quadraticCurveTo(pylonLeftX + 24, 1149, pylonLeftX + 49, 1310);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (!leftPylonIntact && rightPylonIntact) {
    ctx.strokeStyle = '#1c2a38';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(pylonRightX, pylonTopY - 6);
    ctx.quadraticCurveTo(pylonRightX - 25, 1150, pylonRightX - 50, 1310);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(154, 212, 228, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pylonRightX + 1, pylonTopY - 7);
    ctx.quadraticCurveTo(pylonRightX - 24, 1149, pylonRightX - 49, 1310);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (destroyedRatio >= 0.60) {
    ctx.strokeStyle = '#1c2a38';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(pylonLeftX, pylonTopY - 6);
    ctx.quadraticCurveTo(pylonLeftX + 45, 1120, pylonLeftX + 85, 1310);
    ctx.moveTo(pylonRightX, pylonTopY - 6);
    ctx.quadraticCurveTo(pylonRightX - 45, 1120, pylonRightX - 85, 1310);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const leftAnchorX = pylonLeftX;
  const leftAnchorY = pylonTopY - 6;
  const rightAnchorX = pylonRightX;
  const rightAnchorY = pylonTopY - 6;
  const midSagY = 970;

  ctx.strokeStyle = '#111b25';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(leftAnchorX, leftAnchorY);
  ctx.quadraticCurveTo(2200, midSagY, rightAnchorX, rightAnchorY);
  ctx.stroke();

  ctx.strokeStyle = '#33485c';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(leftAnchorX, leftAnchorY);
  ctx.quadraticCurveTo(2200, midSagY, rightAnchorX, rightAnchorY);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(176, 232, 246, 0.50)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(leftAnchorX, leftAnchorY - 1.5);
  ctx.quadraticCurveTo(2200, midSagY - 1.5, rightAnchorX, rightAnchorY - 1.5);
  ctx.stroke();

  ctx.strokeStyle = '#382210';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.intact) {
      const nextB = ARENA_3_BRIDGE_BLOCKS[i + 1];
      const bY = b.y + (b.sag || 0) - 35;
      if (nextB && nextB.intact) {
        const nextBY = nextB.y + (nextB.sag || 0) - 35;
        ctx.moveTo(b.x, bY);
        ctx.lineTo(nextB.x + nextB.w, nextBY);
      } else {
        ctx.moveTo(b.x, bY);
        ctx.lineTo(b.x + b.w + 4, bY + 5);
      }
    }
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(166, 224, 238, 0.34)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.intact) {
      const nextB = ARENA_3_BRIDGE_BLOCKS[i + 1];
      const bY = b.y + (b.sag || 0) - 36;
      if (nextB && nextB.intact) {
        const nextBY = nextB.y + (nextB.sag || 0) - 36;
        ctx.moveTo(b.x, bY);
        ctx.lineTo(nextB.x + nextB.w, nextBY);
      }
    }
  }
  ctx.stroke();

  ctx.strokeStyle = '#2c3f52';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.intact && b.cableAttached) {
      const hx = b.origX + b.w / 2;
      const u = (hx - pylonLeftX) / (pylonRightX - pylonLeftX);
      const cableY = (1 - u) * (1 - u) * leftAnchorY + 2 * (1 - u) * u * midSagY + u * u * rightAnchorY;
      const currentY = b.y + (b.sag || 0);
      ctx.moveTo(hx, cableY);
      ctx.lineTo(hx, currentY);
    }
  }
  ctx.stroke();

  ctx.fillStyle = '#1f2d3c';
  ctx.beginPath();
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.intact && b.cableAttached) {
      const hx = b.origX + b.w / 2;
      const u = (hx - pylonLeftX) / (pylonRightX - pylonLeftX);
      const cableY = (1 - u) * (1 - u) * leftAnchorY + 2 * (1 - u) * u * midSagY + u * u * rightAnchorY;
      const currentY = b.y + (b.sag || 0);
      addRectPath(ctx, hx - 2.5, cableY - 3, 5, 6);
      addRectPath(ctx, hx - 2.5, currentY - 3, 5, 6);
    }
  }
  ctx.fill();

  ctx.fillStyle = '#9ec5d8';
  ctx.beginPath();
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.intact && b.cableAttached) {
      const hx = b.origX + b.w / 2;
      const u = (hx - pylonLeftX) / (pylonRightX - pylonLeftX);
      const cableY = (1 - u) * (1 - u) * leftAnchorY + 2 * (1 - u) * u * midSagY + u * u * rightAnchorY;
      addRectPath(ctx, hx - 1, cableY - 1.5, 2, 2);
    }
  }
  ctx.fill();

  ctx.strokeStyle = '#384c60';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  let hasBrokenCables = false;
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (!b.intact || !b.cableAttached) {
      hasBrokenCables = true;
      const hx = b.origX + b.w / 2;
      const u = (hx - pylonLeftX) / (pylonRightX - pylonLeftX);
      const cableY = (1 - u) * (1 - u) * leftAnchorY + 2 * (1 - u) * u * midSagY + u * u * rightAnchorY;
      const stubLen = 14 + (b.seed ? (b.seed % 5) : (i % 5));
      const smoothBridgeTime = (typeof performance !== 'undefined' ? performance.now() : 0) * 0.0018;
      const vSway = Math.sin(smoothBridgeTime * 3.5 + i * 0.8) * 3;
      ctx.moveTo(hx, cableY);
      ctx.lineTo(hx + vSway, cableY + stubLen);
    }
  }
  if (hasBrokenCables) {
    ctx.stroke();
  }

  ctx.restore();
}

export function drawBridgeBlocks(ctx, camL, camR, camT, camB) {
  const showHangers = !!(ARENA_3_PYLONS.left.intact && ARENA_3_PYLONS.right.intact);
  let hasHangers = false;

  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.x + b.w + 40 < camL || b.x - 40 > camR) continue;
    if (!b.intact && (b.y > 1400 || b.y + b.h + 20 < camT || b.y - 20 > camB)) continue;

    if (b.intact) {
      const currentY = b.y + (b.sag || 0);
      const dmgRatio = 1 - (b.hp / b.maxHp);
      drawWeatheredTimberDeck(ctx, b.x, currentY, b.w, b.h, {
        seed: i * 23,
        damageRatio: dmgRatio,
        plankCount: 2,
        hasGouges: true,
        hasMetal: true,
        hasMoss: true,
        isWet: (currentY + b.h >= 1290),
        animTime
      });
      if (showHangers && b.cableAttached) hasHangers = true;
    } else {
      if (b.vanished || b.isDead) continue;
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      if (b.landDecay && b.landDecay > 0) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - b.landDecay / 45);
        drawSplinteredWoodRubble(ctx, cx, cy, b.w, b.h, b.angle, i * 23);
        ctx.restore();
      } else {
        drawSplinteredWoodRubble(ctx, cx, cy, b.w, b.h, b.angle, i * 23);
      }

      if (b.y + b.h >= 1300 && b.y <= 1360) {
        waterFoamEllipses.push(cx, b.w * 0.75);
      }
    }
  }

  if (hasHangers) {
    ctx.fillStyle = '#1f2d3c';
    ctx.strokeStyle = '#091018';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
      const b = ARENA_3_BRIDGE_BLOCKS[i];
      if (!b.intact || !b.cableAttached || b.x + b.w + 40 < camL || b.x - 40 > camR) continue;
      const hx = b.origX + b.w / 2;
      const currentY = b.y + (b.sag || 0);
      addRectPath(ctx, hx - 3.5, currentY - 3, 7, 7);
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#9ec5d8';
    ctx.beginPath();
    for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
      const b = ARENA_3_BRIDGE_BLOCKS[i];
      if (!b.intact || !b.cableAttached || b.x + b.w + 40 < camL || b.x - 40 > camR) continue;
      const hx = b.origX + b.w / 2;
      const currentY = b.y + (b.sag || 0);
      addRectPath(ctx, hx - 1.2, currentY - 1, 2.4, 2.4);
    }
    ctx.fill();
  }
}
