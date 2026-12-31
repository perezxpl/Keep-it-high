// =========================================================================
// PLAYER/SHOES.JS - F工程 OBUWIA, KOLORYSTYKA I RENDEROWANIE BUTÓW
// Dedykowany moduł fasonów obuwia: ciężkie buty, sneakersy, korki, hi-topy, wysokie glany
// =========================================================================

import { DEFAULT_VISUALS } from './hair.js';
import { getJetpackFlamePalette, drawJetpackThrustPlume } from './jetpack.js';
import { drawHermesAnkleWings } from './renderer/legendaryCosmetics.js';
import { drawCostumeBootCollar, drawCostumeBoot } from './renderer/costumes.js';

export const SHOES_STYLE_LIST = [
  'combat_boots',
  'sneakers',
  'cleats',
  'hitops',
  'high_boots'
];

export const SHOES_STYLE_NAMES = {
  combat_boots: 'Buty Desantowe',
  sneakers: 'Sneakersy Miejskie',
  cleats: 'Korki Bojowe',
  hitops: 'Wysokie Trampki Hi-Top',
  high_boots: 'Wysokie Glany z Klamrami'
};

export const SHOES_COLOR_LIST = [
  '#18181b', // Czerń taktyczna
  '#27272a', // Grafit / Karbon
  '#2e3a24', // Oliwka wojskowa
  '#44382c', // Coyote Tan / Piaskowy
  '#e4e4e7', // Czysta biel / Popiel
  '#991b1b'  // Czerwień Crimson
];

/**
 * Zwraca paletę kolorystyczną obuwia
 */
const _SHOES_PALETTES = {
  '#18181b': { base: '#18181b', light: '#3f3f46', dark: '#09090b', sole: '#09090b', accent: '#71717a' },
  '#27272a': { base: '#27272a', light: '#52525b', dark: '#18181b', sole: '#09090b', accent: '#a1a1aa' },
  '#2e3a24': { base: '#2e3a24', light: '#4b5e3a', dark: '#1a2214', sole: '#18181b', accent: '#65a30d' },
  '#44382c': { base: '#44382c', light: '#6b5845', dark: '#292119', sole: '#18181b', accent: '#d97706' },
  '#e4e4e7': { base: '#e4e4e7', light: '#ffffff', dark: '#a1a1aa', sole: '#27272a', accent: '#09090b' },
  '#991b1b': { base: '#991b1b', light: '#dc2626', dark: '#450a0a', sole: '#09090b', accent: '#fca5a5' }
};
const _shoesCustomPalettes = new Map();

export function getShoesPalette(hex = '#18181b') {
  const key = (typeof hex === 'string' && hex.length > 0) ? hex : '#18181b';
  const preset = _SHOES_PALETTES[key];
  if (preset) return preset;
  let custom = _shoesCustomPalettes.get(key);
  if (!custom) {
    custom = { base: key, light: '#3f3f46', dark: '#18181b', sole: '#09090b', accent: '#71717a' };
    if (_shoesCustomPalettes.size < 64) _shoesCustomPalettes.set(key, custom);
  }
  return custom;
}

/**
 * Zwraca true jeśli dany model to wysokie buty zakrywające nogawkę
 */
export function isHighBoot(style = 'combat_boots') {
  return style === 'high_boots' || style === 'combat_boots' || style === 'hitops';
}

const _CREASE_LIGHT_LUT = Array.from({ length: 17 }, (_, i) => `rgba(255, 255, 255, ${(0.36 * (i / 16)).toFixed(3)})`);
const _CREASE_DARK_LUT = Array.from({ length: 17 }, (_, i) => `rgba(0, 0, 0, ${(0.65 * (i / 16)).toFixed(3)})`);
const _SHOE_OUTLINE = '#0c1117';
const _SHOE_SEAM = 'rgba(10, 14, 20, 0.55)';
const _SHOE_CEL = 'rgba(5, 8, 14, 0.24)';
const _SHOE_BACK_DIM = 'rgba(4, 7, 12, 0.22)';
const _bootPlumeOpts = { length: 11.0 };

/**
 * Renderuje cholewke buta w ukladzie wspolrzednych lydki (shin frame),
 * wywolywane PO narysowaniu nogawki spodni, tak aby wyzsze buty zakrywaly nogawke.
 */
export function drawBootCollarOverPants(ctx, style, color, isFrontLeg, muscle, l2, achillesHalfW, v, facing = 1) {
  const pal = getShoesPalette(color || v.shoesColor || '#18181b');
  const bCol = color || v.shoesColor || '#18181b';

  const bootSkin = v && v.bootsSkin;
  const isLegendBoot = (bootSkin === 'hermes_boots' || bootSkin === 'ronin_boots');
  if (v && v.costumeSkin && !isLegendBoot) {
    drawCostumeBootCollar(ctx, isFrontLeg, muscle, l2, achillesHalfW, v.costumeSkin);
    if (v.hasRocketBoots === true) {
      drawRocketBootsCalfGreave(ctx, isFrontLeg, muscle, l2, achillesHalfW, v, facing);
    } else if (v.hasKineticPistons === true) {
      drawKineticPistonCalfBrace(ctx, isFrontLeg, muscle, l2, achillesHalfW, v, facing, v.pistonCompression);
    }
    return;
  }

  const collarRim = isFrontLeg ? 'rgba(255, 255, 255, 0.15)' : 'rgba(255, 255, 255, 0.06)';
  const collarLW = isFrontLeg ? 1.55 : 1.4;

  if (style === 'high_boots') {
    // 1. WYSOKIE GLANY Z KLAMRAMI
    const collarTop = l2 - 9.4 * muscle;
    const collarH = 9.4 * muscle;
    const collarHalfW = achillesHalfW * 1.36;

    ctx.fillStyle = bCol;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(collarTop, -collarHalfW, collarH, collarHalfW * 2, 1.1);
    else ctx.rect(collarTop, -collarHalfW, collarH, collarHalfW * 2);
    ctx.fill();
    ctx.fillStyle = _SHOE_CEL;
    ctx.fillRect(collarTop, 0.2, collarH, collarHalfW - 0.2);
    if (!isFrontLeg) {
      ctx.fillStyle = _SHOE_BACK_DIM;
      ctx.fill();
    }
    ctx.strokeStyle = collarRim;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(collarTop + 0.8, -collarHalfW + 0.55);
    ctx.lineTo(collarTop + collarH - 0.8, -collarHalfW + 0.55);
    ctx.stroke();
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = collarLW;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(collarTop, -collarHalfW, collarH, collarHalfW * 2, 1.1);
    else ctx.rect(collarTop, -collarHalfW, collarH, collarHalfW * 2);
    ctx.stroke();

    // Dwa poprzeczne pasy z klamrami opinajace nogawke
    const strap1X = collarTop + 1.8;
    const strap2X = collarTop + 5.2;
    ctx.fillStyle = '#181e26';
    ctx.fillRect(strap1X, -collarHalfW - 0.2, 1.8, collarHalfW * 2 + 0.4);
    ctx.fillRect(strap2X, -collarHalfW - 0.2, 1.8, collarHalfW * 2 + 0.4);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(strap1X - 0.15, -1.25, 2.1, 2.5);
    ctx.fillRect(strap2X - 0.15, -1.25, 2.1, 2.5);
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = 0.7;
    ctx.strokeRect(strap1X - 0.15, -1.25, 2.1, 2.5);
    ctx.strokeRect(strap2X - 0.15, -1.25, 2.1, 2.5);

  } else if (style === 'hitops') {
    // 2. WYSOKIE TRAMPKI HI-TOP
    const collarTop = l2 - 7.6 * muscle;
    const collarH = 7.6 * muscle;
    const collarHalfW = achillesHalfW * 1.26;

    ctx.fillStyle = bCol;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(collarTop, -collarHalfW, collarH, collarHalfW * 2, 1.0);
    else ctx.rect(collarTop, -collarHalfW, collarH, collarHalfW * 2);
    ctx.fill();
    ctx.fillStyle = _SHOE_CEL;
    ctx.fillRect(collarTop, 0.2, collarH, collarHalfW - 0.2);
    if (!isFrontLeg) {
      ctx.fillStyle = _SHOE_BACK_DIM;
      ctx.fill();
    }
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = collarLW;
    ctx.stroke();

    if (isFrontLeg) {
      ctx.fillStyle = '#e4e4e7';
      ctx.beginPath();
      ctx.arc(collarTop + 3.2, 0, 1.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = _SHOE_OUTLINE;
      ctx.lineWidth = 0.6;
      ctx.stroke();
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.arc(collarTop + 3.2, 0, 0.65, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#e4e4e7';
    for (let lx = collarTop + 1.2; lx <= l2 - 1.5; lx += 1.8) {
      ctx.fillRect(lx, -collarHalfW, 0.9, 0.6);
    }

  } else if (style === 'combat_boots') {
    // 3. BUTY DESANTOWE - czysta, zwezana cholewka przy kostce z wyscielanym kolnierzem i haczykami
    const collarTop = l2 - 6.8 * muscle;
    const collarH = 6.8 * muscle;
    const topHalfW = achillesHalfW * 1.24;
    const botHalfW = achillesHalfW * 1.38;

    const traceBootCollar = () => {
      ctx.beginPath();
      ctx.moveTo(collarTop, -topHalfW);
      ctx.lineTo(collarTop + collarH, -botHalfW);
      ctx.lineTo(collarTop + collarH, botHalfW);
      ctx.lineTo(collarTop, topHalfW);
      ctx.closePath();
    };

    traceBootCollar();
    ctx.fillStyle = bCol;
    ctx.fill();

    // Tylny cien cholewki (+Y)
    ctx.fillStyle = _SHOE_CEL;
    ctx.beginPath();
    ctx.moveTo(collarTop, 0.15);
    ctx.lineTo(collarTop + collarH, 0.15);
    ctx.lineTo(collarTop + collarH, botHalfW);
    ctx.lineTo(collarTop, topHalfW);
    ctx.closePath();
    ctx.fill();

    if (!isFrontLeg) {
      traceBootCollar();
      ctx.fillStyle = _SHOE_BACK_DIM;
      ctx.fill();
    }

    // Przedni rim light na krawedzi cholewki
    ctx.strokeStyle = collarRim;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(collarTop + 1.4, -topHalfW + 0.45);
    ctx.lineTo(collarTop + collarH - 0.6, -botHalfW + 0.55);
    ctx.stroke();

    traceBootCollar();
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = collarLW;
    ctx.stroke();

    // Wyscielany taktyczny walek kolnierza na gorze cholewki
    ctx.fillStyle = '#181e26';
    ctx.fillRect(collarTop - 0.35, -topHalfW - 0.25, 1.7, topHalfW * 2 + 0.5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(collarTop - 0.15, -topHalfW, 1.2, 0.55);
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = 0.85;
    ctx.strokeRect(collarTop - 0.35, -topHalfW - 0.25, 1.7, topHalfW * 2 + 0.5);

    // Pasek stabilizujacy kostke + przelotki szybkiego sznurowania (speed hooks)
    ctx.fillStyle = 'rgba(10, 14, 20, 0.45)';
    ctx.fillRect(collarTop + 2.6, -topHalfW * 0.85, 1.15, topHalfW * 1.7);
    if (isFrontLeg) {
      ctx.fillStyle = '#94a3b8';
      for (let lx = collarTop + 1.8; lx <= l2 - 1.2; lx += 1.75) {
        ctx.fillRect(lx, -botHalfW * 0.96, 0.95, 0.72);
      }
    }

  } else if (style === 'cleats') {
    // 4. KORKI BOJOWE - elastyczny mankiet kompresyjny
    const collarTop = l2 - 4.2 * muscle;
    const collarH = 4.2 * muscle;
    const collarHalfW = achillesHalfW * 1.15;

    ctx.fillStyle = '#181e26';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(collarTop, -collarHalfW, collarH, collarHalfW * 2, 0.8);
    else ctx.rect(collarTop, -collarHalfW, collarH, collarHalfW * 2);
    ctx.fill();
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = collarLW - 0.1;
    ctx.stroke();

  } else {
    // 5. SNEAKERSY MIEJSKIE - niski kolnierz pod kostka ze sciagaczem skarpety
    const collarTop = l2 - 3.8 * muscle;
    const collarH = 3.8 * muscle;
    const collarHalfW = achillesHalfW * 1.15;

    ctx.fillStyle = '#e4e4e7';
    ctx.fillRect(collarTop - 1.4, -collarHalfW * 0.95, 1.4, collarHalfW * 1.9);
    ctx.strokeStyle = _SHOE_SEAM;
    ctx.lineWidth = 0.6;
    ctx.strokeRect(collarTop - 1.4, -collarHalfW * 0.95, 1.4, collarHalfW * 1.9);

    ctx.fillStyle = bCol;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(collarTop, -collarHalfW, collarH, collarHalfW * 2, 0.8);
    else ctx.rect(collarTop, -collarHalfW, collarH, collarHalfW * 2);
    ctx.fill();
    if (!isFrontLeg) {
      ctx.fillStyle = _SHOE_BACK_DIM;
      ctx.fill();
    }
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = collarLW - 0.1;
    ctx.stroke();
  }

  // NAKLADKA EGZOSZKIELETOWA I WSKAZNIK MOCY LED NA LYDCE (KLASA STRIKER / ENFORCER)
  if (v && v.hasRocketBoots === true) {
    drawRocketBootsCalfGreave(ctx, isFrontLeg, muscle, l2, achillesHalfW, v, facing);
  } else if (v && v.hasKineticPistons === true) {
    drawKineticPistonCalfBrace(ctx, isFrontLeg, muscle, l2, achillesHalfW, v, facing, v.pistonCompression);
  }
}

/**
 * Renderuje przemyslowy silownik pneumatyczny / hydrauliczny na tyle lydki i piecie buta (Klasa Enforcer).
 */
export function drawKineticPistonCalfBrace(ctx, isFrontLeg, muscle = 1.0, l2 = 26.0, achillesHalfW = 2.8, v = {}, facing = 1, compressionRatio = 0) {
  const strutTop = l2 - 14.2 * muscle;
  const strutH = 13.8 * muscle;
  const comp = Math.max(0, Math.min(1.0, (typeof compressionRatio === 'number') ? compressionRatio : (v.pistonCompression || 0)));

  ctx.save();

  // 1. TYL LYDKI - PANCERNA PLYTA MONTAZOWA ZE STALI WEGLOWEJ
  const greaveW = achillesHalfW * 1.25;
  const greaveY = achillesHalfW * 0.18;
  ctx.fillStyle = isFrontLeg ? '#181e26' : '#0f131a';
  ctx.strokeStyle = _SHOE_OUTLINE;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(strutTop, greaveY, strutH, greaveW, 1.2);
  else ctx.rect(strutTop, greaveY, strutH, greaveW);
  ctx.fill();
  ctx.stroke();

  // Klamry zaciskowe wokol lydki
  ctx.fillStyle = '#262f3b';
  ctx.fillRect(strutTop + 1.2, -achillesHalfW * 0.95, 1.6, achillesHalfW * 2.1);
  ctx.fillRect(l2 - 3.2, -achillesHalfW * 0.95, 1.6, achillesHalfW * 2.1);
  ctx.fillStyle = '#71717a';
  ctx.fillRect(strutTop + 1.4, greaveY + 0.3, 1.0, 1.0);
  ctx.fillRect(l2 - 3.0, greaveY + 0.3, 1.0, 1.0);

  // 2. CYLINDER PNEUMATYCZNY (ZERO gradientow - plaski metal + cel-shade + rim)
  const cylX = strutTop + 2.2;
  const cylLen = 6.0 * muscle;
  const cylY = greaveY + greaveW * 0.22;
  const cylH = greaveW * 0.58;

  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(cylX, cylY, cylLen, cylH, 0.8);
  else ctx.rect(cylX, cylY, cylLen, cylH);
  ctx.fill();
  ctx.fillStyle = 'rgba(5, 8, 14, 0.32)';
  ctx.fillRect(cylX, cylY + cylH * 0.55, cylLen, cylH * 0.45);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(cylX + 0.3, cylY + 0.2, cylLen - 0.6, cylH * 0.24);
  ctx.strokeStyle = _SHOE_OUTLINE;
  ctx.lineWidth = 0.75;
  ctx.stroke();

  // 3. TŁOK HYDRAULICZNY / CHROMOWANY RDZEŃ (ŚCIŚNIĘTY PROPORCJONALNIE DO PRZYSIADU)
  const maxStroke = 4.6 * muscle;
  const currentStroke = maxStroke * (1.0 - comp * 0.65);
  const rodX = cylX + cylLen;
  const rodY = cylY + cylH * 0.22;
  const rodH = cylH * 0.56;

  ctx.fillStyle = '#f4f4f5';
  ctx.strokeStyle = '#71717a';
  ctx.lineWidth = 0.5;
  ctx.fillRect(rodX, rodY, currentStroke, rodH);
  ctx.strokeRect(rodX, rodY, currentStroke, rodH);

  // 4. PRZEMYSŁOWA SPRĘŻYNA SKOKOWA NAWINIĘTA NA TŁOK
  ctx.strokeStyle = '#d4d4d8';
  ctx.lineWidth = 0.9;
  const coils = 5;
  const coilSpacing = Math.max(0.6, currentStroke / coils);
  ctx.beginPath();
  for (let c = 0; c < coils; c++) {
    const cx = rodX + c * coilSpacing;
    ctx.moveTo(cx, rodY - 0.5);
    ctx.lineTo(cx + coilSpacing * 0.5, rodY + rodH + 0.5);
  }
  ctx.stroke();

  // 5. ZAWÓR UPUSTOWY CIŚNIENIA Z MOSIĄDZU
  const valveX = cylX + cylLen * 0.35;
  const valveY = cylY - 1.2;
  ctx.fillStyle = '#eab308';
  ctx.strokeStyle = '#713f12';
  ctx.lineWidth = 0.5;
  ctx.fillRect(valveX, valveY, 1.8, 1.2);
  ctx.strokeRect(valveX, valveY, 1.8, 1.2);

  // Głowica zaworu
  ctx.fillStyle = comp > 0.85 ? '#ef4444' : '#ca8a04';
  ctx.fillRect(valveX + 0.3, valveY - 0.7, 1.2, 0.7);

  ctx.restore();
}

/**
 * Renderuje opancerzoną nakładkę egzoszkieletową na łydce wraz z pionowym wskaźnikiem LED mocy
 */
export function drawRocketBootsCalfGreave(ctx, isFrontLeg, muscle = 1.0, l2 = 24.0, achillesHalfW = 2.4, v = {}, facing = 1) {
  const strutTop = l2 - 13.0 * muscle;
  const strutH = 12.8 * muscle;
  const bootSkin = v && v.bootsSkin;
  const isHermes = (bootSkin === 'hermes_boots' || bootSkin === 'ronin_boots');
  const isRonin = bootSkin === 'ronin_boots';
  const flameCol = isRonin ? '#ff5c18' : (isHermes ? '#eab308' : (v.jetpackColor || '#00e5ff'));
  const flamePal = getJetpackFlamePalette ? getJetpackFlamePalette(flameCol) : { base: flameCol, glow: flameCol };

  ctx.save();

  // 1. TYTANOWA / LEGENDARNA SZYNOPŁYTA EGZOSZKIELETU NA TYLE ŁYDKI
  ctx.fillStyle = isHermes
    ? (isFrontLeg ? '#181e29' : '#0f131b')
    : (isFrontLeg ? '#1f2937' : '#111827');
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  const greaveW = achillesHalfW * (isHermes ? 1.25 : 1.15);
  const greaveY = achillesHalfW * 0.15;
  if (ctx.roundRect) {
    ctx.roundRect(strutTop, greaveY, strutH, greaveW * 0.9, 1.2);
  } else {
    ctx.rect(strutTop, greaveY, strutH, greaveW * 0.9);
  }
  ctx.fill();
  ctx.stroke();

  // Krawędź wzmacniająca z fazowaniem (zloto / bursztyn dla legendarnych butow)
  ctx.strokeStyle = isRonin
    ? (isFrontLeg ? '#ff8a00' : '#c2560a')
    : (isHermes ? (isFrontLeg ? '#f5c451' : '#b88924') : '#475569');
  ctx.lineWidth = isHermes ? 0.95 : 0.6;
  ctx.beginPath();
  ctx.moveTo(strutTop + 0.8, greaveY + greaveW * 0.9 - 0.5);
  ctx.lineTo(strutTop + strutH - 0.8, greaveY + greaveW * 0.9 - 0.5);
  ctx.stroke();

  // 2. METALOWE KLAMRY MOCUJĄCE DO ŁYDKI
  const strapCol = isRonin ? '#141820' : (isHermes ? '#2c1e12' : '#0f172a');
  const clampCol = isRonin
    ? (isFrontLeg ? '#ff8a00' : '#c2560a')
    : (isHermes ? (isFrontLeg ? '#f5c451' : '#c58f1a') : '#94a3b8');
  // Górna klamra obejmująca całą łydkę
  ctx.fillStyle = strapCol;
  ctx.fillRect(strutTop + 1.6, -achillesHalfW * 0.95, 1.8, achillesHalfW * 2.2);
  ctx.fillStyle = clampCol;
  ctx.fillRect(strutTop + 1.9, greaveY + greaveW * 0.3, 1.2, 1.0);

  // Dolna klamra przy stawie skokowym
  ctx.fillStyle = strapCol;
  ctx.fillRect(l2 - 3.4, -achillesHalfW * 0.95, 1.8, achillesHalfW * 2.2);
  ctx.fillStyle = clampCol;
  ctx.fillRect(l2 - 3.1, greaveY + greaveW * 0.3, 1.2, 1.0);

  // Tłoczek siłownika hydraulicznego biegnący do dyszy buta na pięcie
  ctx.fillStyle = '#64748b';
  ctx.fillRect(l2 - 2.0, greaveY + greaveW * 0.25, 2.8, 1.2);
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 0.5;
  ctx.strokeRect(l2 - 2.0, greaveY + greaveW * 0.25, 2.8, 1.2);

  // 3. PIONOWY WSKAŹNIK MOCY LED (FUEL/POWER INDICATOR)
  // Wyfrezowane czarne korytko pod diody
  const gaugeX = strutTop + 3.8;
  const gaugeW = 6.8 * muscle;
  const gaugeY = greaveY + greaveW * 0.25;
  const gaugeH = 2.0;

  ctx.fillStyle = '#030712';
  ctx.fillRect(gaugeX, gaugeY, gaugeW, gaugeH);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 0.5;
  ctx.strokeRect(gaugeX, gaugeY, gaugeW, gaugeH);

  // Obliczenie poziomu paliwa / gotowości do Dashu
  const curFuel = (typeof v.jetFuel === 'number') ? v.jetFuel : 144;
  const maxFuel = (typeof v.jetMax === 'number' && v.jetMax > 0) ? v.jetMax : 144;
  const ratio = Math.max(0, Math.min(1.0, curFuel / maxFuel));

  // 4 segmenty LED wskaźnika energii
  // Segment 1 (>= 20%): podstawa
  // Segment 2 (>= 50%): GOTOWY 1 SUPER DASH!
  // Segment 3 (>= 75%): ładowanie drugiego
  // Segment 4 (>= 98%): GOTOWE 2 SUPER DASHE (PEŁNY BAK)!
  const segW = (gaugeW - 2.0) / 4;
  const isBlinkLow = (ratio < 0.50) && (Math.floor(performance.now() / 200) % 2 === 0);

  for (let i = 0; i < 4; i++) {
    const segX = gaugeX + 0.5 + i * (segW + 0.3);
    const reqRatio = (i + 1) * 0.25;
    const isLit = ratio >= reqRatio || (i === 0 && ratio > 0.08);

    if (isLit) {
      if (ratio < 0.50 && i === 0 && isBlinkLow) {
        // Ostrzeżenie: brak energii na kolejny Super Dash (miga na czerwono)
        ctx.fillStyle = '#ef4444';
      } else {
        // Pełna moc w kolorze płomienia jetpacka
        ctx.fillStyle = flamePal.base || flameCol;
      }
    } else {
      ctx.fillStyle = '#1e293b'; // Wygaszona dioda
    }

    ctx.fillRect(segX, gaugeY + 0.35, segW - 0.3, gaugeH - 0.7);
  }

  ctx.restore();
}

/**
 * Renderuje geometrie cholewki i podeszwy danego modelu buta w ukladzie stopy
 */
function drawFootwearShape(ctx, style, color, isFrontLeg, muscle, isSculpted, v, bootLen, pal, bCol, bootGrad) {
  const legendBootSkin = v && v.bootsSkin;
  if (legendBootSkin === 'hermes_boots' || legendBootSkin === 'ronin_boots') {
    // =========================================================================
    // LEGENDARNE BUTY (SERAFIN / CYBER-RONIN)
    // =========================================================================
    const isRonin = legendBootSkin === 'ronin_boots';
    const goldBright = isRonin
      ? (isFrontLeg ? '#ff8a00' : '#c2560a')
      : (isFrontLeg ? '#f5c451' : '#c58f1a');
    const goldDark = isRonin
      ? (isFrontLeg ? '#b84208' : '#7a2b04')
      : (isFrontLeg ? '#a87618' : '#78520e');
    const armorDark = isFrontLeg ? '#1b2230' : '#111620';
    const armorMid = isFrontLeg ? '#2c3648' : '#1c2330';
    const specularCol = isRonin ? '#ffe082' : '#fff3c4';
    const strapCol = isRonin ? '#181e28' : '#3b2514';

    // Cholewka z ciemnego pancerza
    ctx.beginPath();
    ctx.moveTo(-3.8, -4.4);
    ctx.quadraticCurveTo(-4.6, -1.2, -4.5, 2.4);
    ctx.lineTo(bootLen - 0.4, 2.4);
    ctx.quadraticCurveTo(bootLen + 1.4, 2.1, bootLen + 0.9, 0.2);
    ctx.quadraticCurveTo(bootLen + 0.3, -1.4, bootLen - 2.4, -1.6);
    ctx.quadraticCurveTo(3.5, -2.0, 2.5, -4.4);
    ctx.closePath();
    ctx.fillStyle = armorDark;
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Akcentowany kolnierz cholewki
    ctx.fillStyle = goldBright;
    ctx.fillRect(-3.6, -4.4, 6.0, 1.3);
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 0.6;
    ctx.strokeRect(-3.6, -4.4, 6.0, 1.3);

    // Pancerz noska (toe cap)
    ctx.beginPath();
    ctx.moveTo(bootLen - 3.6, -1.4);
    ctx.quadraticCurveTo(bootLen + 0.3, -1.3, bootLen + 0.9, 0.2);
    ctx.quadraticCurveTo(bootLen + 1.3, 2.0, bootLen - 0.4, 2.3);
    ctx.lineTo(bootLen - 3.8, 2.3);
    ctx.quadraticCurveTo(bootLen - 4.2, 0.4, bootLen - 3.6, -1.4);
    ctx.closePath();
    ctx.fillStyle = isRonin ? armorMid : goldBright;
    ctx.fill();
    ctx.strokeStyle = isRonin ? goldBright : '#09090b';
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Blik na nosku
    ctx.fillStyle = specularCol;
    ctx.fillRect(bootLen - 2.4, -0.7, 2.1, 0.7);

    // Pancerne wstawki na podbiciu i pasy z klamrami
    ctx.fillStyle = armorMid;
    ctx.fillRect(-2.4, -2.4, 4.8, 3.6);
    ctx.strokeStyle = strapCol;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(-1.2, -2.5); ctx.lineTo(3.4, -0.4);
    ctx.moveTo(1.2, -2.8); ctx.lineTo(5.0, -0.8);
    ctx.stroke();
    ctx.fillStyle = goldBright;
    ctx.fillRect(0.6, -2.2, 1.6, 1.4);
    ctx.fillRect(2.7, -1.6, 1.5, 1.3);

    // Ciezka podeszwa z akcentowanym otokiem (welt)
    ctx.fillStyle = goldDark;
    ctx.fillRect(-4.6, 2.1, bootLen + 5.2, 1.05);
    ctx.fillStyle = goldBright;
    ctx.fillRect(-4.4, 2.15, bootLen + 4.8, 0.55);

    ctx.fillStyle = '#0a0d12';
    ctx.beginPath();
    ctx.moveTo(-4.7, 3.0);
    ctx.lineTo(bootLen + 0.8, 3.0);
    ctx.lineTo(bootLen + 0.5, 4.4);
    ctx.lineTo(1.6, 4.4);
    ctx.lineTo(1.2, 3.8);
    ctx.lineTo(-0.8, 3.8);
    ctx.lineTo(-1.2, 4.4);
    ctx.lineTo(-4.6, 4.4);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (v && v.costumeSkin) {
    drawCostumeBoot(ctx, bootLen, isFrontLeg, v.costumeSkin);
    return;
  }

  const bootOuterLW = isFrontLeg ? 1.6 : 1.45;
  const bootRim = isFrontLeg ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.06)';

  if (style === 'combat_boots') {
    // =========================================================================
    // 1. PRZEPROJEKTOWANE CIEZKIE BUTY BOJOWE (Tactical Combat Boots)
    // =========================================================================
    const traceCombatUpper = () => {
      ctx.beginPath();
      ctx.moveTo(-3.8, -3.9);
      ctx.lineTo(-4.45, -0.4);
      ctx.lineTo(-4.45, 2.35);
      ctx.lineTo(bootLen + 0.55, 2.35);
      ctx.lineTo(bootLen + 0.85, 0.55);
      ctx.lineTo(bootLen - 0.35, -1.05);
      ctx.lineTo(bootLen - 2.9, -1.55);
      ctx.lineTo(3.3, -2.15);
      ctx.lineTo(2.15, -3.9);
      ctx.closePath();
    };

    traceCombatUpper();
    ctx.fillStyle = bCol;
    ctx.fill();

    // Cel-shading: tylny/dolny pas cienia na piecie i boku cholewki
    ctx.fillStyle = _SHOE_CEL;
    ctx.beginPath();
    ctx.moveTo(-3.8, -3.9);
    ctx.lineTo(-4.45, -0.4);
    ctx.lineTo(-4.45, 2.35);
    ctx.lineTo(bootLen + 0.4, 2.35);
    ctx.lineTo(bootLen - 0.8, 1.05);
    ctx.lineTo(-0.8, 0.95);
    ctx.lineTo(-1.1, -3.9);
    ctx.closePath();
    ctx.fill();

    // Wzmocniony kanciasty czubek buta (composite toe cap)
    ctx.fillStyle = 'rgba(12, 17, 23, 0.34)';
    ctx.beginPath();
    ctx.moveTo(bootLen - 3.0, -1.5);
    ctx.lineTo(bootLen - 0.35, -1.05);
    ctx.lineTo(bootLen + 0.85, 0.55);
    ctx.lineTo(bootLen + 0.55, 2.35);
    ctx.lineTo(bootLen - 3.3, 2.35);
    ctx.lineTo(bootLen - 2.6, 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = _SHOE_SEAM;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Wzmocnienie piety (heel counter) + pasek stabilizujacy na podbiciu
    ctx.fillStyle = 'rgba(12, 17, 23, 0.28)';
    ctx.beginPath();
    ctx.moveTo(-4.4, -0.2);
    ctx.lineTo(-1.4, 0.35);
    ctx.lineTo(-0.9, 2.35);
    ctx.lineTo(-4.45, 2.35);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#181e26';
    ctx.beginPath();
    ctx.moveTo(-0.3, -2.5);
    ctx.lineTo(3.4, 0.9);
    ctx.lineTo(2.4, 1.9);
    ctx.lineTo(-1.3, -1.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = _SHOE_SEAM;
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Sznurowanie i metalowe oczka na podbiciu + rim light na nosku
    ctx.strokeStyle = isFrontLeg ? '#94a3b8' : '#475569';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(1.2, -3.15); ctx.lineTo(2.6, -2.85);
    ctx.moveTo(1.9, -2.15); ctx.lineTo(3.4, -1.85);
    ctx.moveTo(2.9, -1.25); ctx.lineTo(4.4, -0.95);
    ctx.stroke();

    ctx.strokeStyle = bootRim;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(2.4, -3.55);
    ctx.lineTo(bootLen - 2.9, -1.25);
    ctx.lineTo(bootLen - 0.55, -0.75);
    ctx.lineTo(bootLen + 0.35, 0.5);
    ctx.stroke();

    if (!isFrontLeg) {
      traceCombatUpper();
      ctx.fillStyle = _SHOE_BACK_DIM;
      ctx.fill();
    }

    // Zewnetrzny kontur cholewki buta
    traceCombatUpper();
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = bootOuterLW;
    ctx.stroke();

    // Grubsza ciemna podeszwa Vibram z kontrastowym otokiem midsole i zabkami bieznika (dokladna linia y=4.3)
    ctx.fillStyle = '#262f3b';
    ctx.fillRect(-4.55, 2.05, bootLen + 5.3, 0.72);
    ctx.fillStyle = '#0c1117';
    ctx.beginPath();
    ctx.moveTo(-4.65, 2.65);
    ctx.lineTo(bootLen + 0.85, 2.65);
    ctx.lineTo(bootLen + 0.55, 4.3);
    ctx.lineTo(2.2, 4.3);
    ctx.lineTo(1.75, 3.65);
    ctx.lineTo(-0.45, 3.65);
    ctx.lineTo(-0.85, 4.35);
    ctx.lineTo(-4.5, 4.35);
    ctx.closePath();
    ctx.fill();

    // Subtelny blik krawedzi podeszwy + zabki bieznika
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(-4.3, 2.15, bootLen + 4.7, 0.32);
    ctx.fillStyle = '#05080c';
    for (let lx = -4.2; lx <= -1.4; lx += 1.35) ctx.fillRect(lx, 4.05, 0.95, 0.72);
    for (let lx = 2.5; lx <= bootLen - 0.6; lx += 1.55) ctx.fillRect(lx, 3.95, 1.05, 0.75);

  } else if (style === 'sneakers') {
    // =========================================================================
    // 2. NISKIE SNEAKERSY (Vans Defcon / Altama Maritime Trainers)
    // =========================================================================
    ctx.beginPath();
    ctx.moveTo(-3.4, -2.2);
    ctx.quadraticCurveTo(-4.2, 0.0, -4.0, 2.4);
    ctx.lineTo(bootLen - 0.4, 2.4);
    ctx.quadraticCurveTo(bootLen + 1.0, 2.2, bootLen + 0.6, 0.4);
    ctx.quadraticCurveTo(bootLen + 0.0, -0.9, bootLen - 2.4, -1.1);
    ctx.quadraticCurveTo(2.8, -1.4, 1.8, -2.4);
    ctx.closePath();
    ctx.fillStyle = bCol;
    ctx.fill();
    ctx.fillStyle = _SHOE_CEL;
    ctx.fillRect(-4.0, 0.4, bootLen + 4.4, 2.0);
    if (!isFrontLeg) {
      ctx.fillStyle = _SHOE_BACK_DIM;
      ctx.fill();
    }
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = bootOuterLW - 0.1;
    ctx.stroke();

    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-2.5, 0.4);
    ctx.quadraticCurveTo(1.5, 0.0, bootLen - 3.8, 1.6);
    ctx.stroke();

    if (isFrontLeg) {
      ctx.strokeStyle = '#e4e4e7';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(1.2, -1.8); ctx.lineTo(2.4, -1.5);
      ctx.moveTo(2.2, -1.0); ctx.lineTo(3.4, -0.7);
      ctx.moveTo(3.2, -0.2); ctx.lineTo(4.4, 0.1);
      ctx.stroke();
    }

    ctx.fillStyle = '#e4e4e7';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-4.2, 2.2, bootLen + 5.0, 2.0, 0.5);
    else ctx.rect(-4.2, 2.2, bootLen + 5.0, 2.0);
    ctx.fill();
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.strokeStyle = '#181e26';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(-4.0, 3.1);
    ctx.lineTo(bootLen + 0.6, 3.1);
    ctx.stroke();

  } else if (style === 'cleats') {
    // =========================================================================
    // 3. KORKI BOJOWE (Predator Tactical Cleats)
    // =========================================================================
    ctx.beginPath();
    ctx.moveTo(-3.4, -2.4);
    ctx.quadraticCurveTo(-4.0, 0.2, -3.8, 2.5);
    ctx.lineTo(bootLen + 0.2, 2.5);
    ctx.quadraticCurveTo(bootLen + 1.4, 2.0, bootLen + 0.8, 0.2);
    ctx.quadraticCurveTo(bootLen - 0.5, -1.0, bootLen - 2.8, -1.2);
    ctx.quadraticCurveTo(2.4, -1.6, 1.6, -2.6);
    ctx.closePath();
    ctx.fillStyle = bCol;
    ctx.fill();
    ctx.fillStyle = _SHOE_CEL;
    ctx.fillRect(-3.8, 0.5, bootLen + 4.4, 2.0);
    if (!isFrontLeg) {
      ctx.fillStyle = _SHOE_BACK_DIM;
      ctx.fill();
    }
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = bootOuterLW - 0.1;
    ctx.stroke();

    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(bootLen - 4.6, -0.8); ctx.lineTo(bootLen - 3.4, 0.4);
    ctx.moveTo(bootLen - 3.2, -0.4); ctx.lineTo(bootLen - 2.0, 0.8);
    ctx.moveTo(bootLen - 1.8, 0.0); ctx.lineTo(bootLen - 0.6, 1.2);
    ctx.stroke();

    ctx.strokeStyle = bootRim;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-2.0, 1.1);
    ctx.quadraticCurveTo(2.0, 0.2, bootLen - 3.0, 1.9);
    ctx.stroke();

    ctx.fillStyle = _SHOE_OUTLINE;
    ctx.fillRect(-4.0, 2.4, bootLen + 4.6, 0.95);

    ctx.fillStyle = '#71717a';
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = 0.65;
    const drawStud = (sx) => {
      ctx.beginPath();
      ctx.moveTo(sx - 0.5, 3.2);
      ctx.lineTo(sx + 0.5, 3.2);
      ctx.lineTo(sx + 0.3, 4.6);
      ctx.lineTo(sx - 0.3, 4.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    drawStud(-3.2);
    drawStud(-1.4);
    drawStud(bootLen - 4.2);
    drawStud(bootLen - 1.8);

  } else if (style === 'hitops') {
    // =========================================================================
    // 4. WYSOKIE TRAMPKI HI-TOP
    // =========================================================================
    ctx.beginPath();
    ctx.moveTo(-3.6, -3.2);
    ctx.quadraticCurveTo(-4.2, -0.6, -4.2, 2.4);
    ctx.lineTo(bootLen - 0.5, 2.4);
    ctx.quadraticCurveTo(bootLen + 1.1, 2.1, bootLen + 0.7, 0.4);
    ctx.quadraticCurveTo(bootLen + 0.1, -1.0, bootLen - 2.5, -1.2);
    ctx.quadraticCurveTo(3.0, -1.6, 2.0, -3.2);
    ctx.closePath();
    ctx.fillStyle = bCol;
    ctx.fill();
    ctx.fillStyle = _SHOE_CEL;
    ctx.fillRect(-4.2, 0.3, bootLen + 4.6, 2.1);
    if (!isFrontLeg) {
      ctx.fillStyle = _SHOE_BACK_DIM;
      ctx.fill();
    }
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = bootOuterLW - 0.1;
    ctx.stroke();

    ctx.fillStyle = '#e4e4e7';
    ctx.beginPath();
    ctx.moveTo(bootLen - 3.0, -0.8);
    ctx.quadraticCurveTo(bootLen + 0.2, -0.6, bootLen + 0.7, 0.4);
    ctx.lineTo(bootLen + 0.5, 2.4);
    ctx.lineTo(bootLen - 3.0, 2.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    if (isFrontLeg) {
      ctx.strokeStyle = '#e4e4e7';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(1.2, -2.6); ctx.lineTo(2.4, -2.3);
      ctx.moveTo(2.0, -1.8); ctx.lineTo(3.2, -1.5);
      ctx.moveTo(2.8, -1.0); ctx.lineTo(4.0, -0.7);
      ctx.moveTo(3.8, -0.2); ctx.lineTo(5.0, 0.1);
      ctx.stroke();
    }

    ctx.fillStyle = '#e4e4e7';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-4.4, 2.3, bootLen + 5.2, 2.1, 0.5);
    else ctx.rect(-4.4, 2.3, bootLen + 5.2, 2.1);
    ctx.fill();
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.strokeStyle = '#181e26';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(-4.2, 3.2);
    ctx.lineTo(bootLen + 0.6, 3.2);
    ctx.stroke();

  } else {
    // =========================================================================
    // 5. WYSOKIE GLANY Z KLAMRAMI (High Combat Jump Boots)
    // =========================================================================
    ctx.beginPath();
    ctx.moveTo(-3.8, -3.8);
    ctx.lineTo(-4.5, -0.6);
    ctx.lineTo(-4.5, 2.45);
    ctx.lineTo(bootLen + 0.5, 2.45);
    ctx.lineTo(bootLen + 0.85, 0.35);
    ctx.lineTo(bootLen - 0.3, -1.2);
    ctx.lineTo(bootLen - 2.7, -1.6);
    ctx.lineTo(3.2, -2.0);
    ctx.lineTo(2.2, -3.8);
    ctx.closePath();
    ctx.fillStyle = bCol;
    ctx.fill();
    ctx.fillStyle = _SHOE_CEL;
    ctx.fillRect(-4.4, 0.35, bootLen + 4.8, 2.1);
    if (!isFrontLeg) {
      ctx.fillStyle = _SHOE_BACK_DIM;
      ctx.fill();
    }
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = bootOuterLW;
    ctx.stroke();

    // Stalowe okucie noska (Steel Toe Cap) + blik
    ctx.fillStyle = '#262f3b';
    ctx.beginPath();
    ctx.moveTo(bootLen - 2.9, -0.8);
    ctx.lineTo(bootLen + 0.3, -0.35);
    ctx.lineTo(bootLen + 0.85, 0.35);
    ctx.lineTo(bootLen + 0.5, 2.45);
    ctx.lineTo(bootLen - 2.9, 2.45);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = bootRim;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(bootLen - 2.4, -0.35);
    ctx.lineTo(bootLen + 0.25, 0.15);
    ctx.stroke();
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Poprzeczny skorzany pas z metaliczna klamra na podbiciu
    ctx.fillStyle = '#181e26';
    ctx.beginPath();
    ctx.moveTo(0.5, -1.4);
    ctx.lineTo(4.2, 1.8);
    ctx.lineTo(3.2, 2.75);
    ctx.lineTo(-0.5, -0.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = 0.75;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(1.4, 0.2, 2.15, 2.15);
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.lineWidth = 0.65;
    ctx.strokeRect(1.4, 0.2, 2.15, 2.15);

    // Gruba pancerna podeszwa platformowa z glebokim bieznikiem
    ctx.fillStyle = '#262f3b';
    ctx.fillRect(-4.6, 2.1, bootLen + 5.4, 0.65);
    ctx.fillStyle = '#0c1117';
    ctx.beginPath();
    ctx.moveTo(-4.6, 2.6);
    ctx.lineTo(bootLen + 0.8, 2.6);
    ctx.lineTo(bootLen + 0.5, 4.4);
    ctx.lineTo(2.2, 4.4);
    ctx.lineTo(1.8, 3.6);
    ctx.lineTo(-0.4, 3.6);
    ctx.lineTo(-0.8, 4.5);
    ctx.lineTo(-4.5, 4.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#05080c';
    for (let lx = -4.2; lx <= -1.2; lx += 1.4) ctx.fillRect(lx, 4.1, 1.0, 0.8);
    for (let lx = 2.4; lx <= bootLen - 0.6; lx += 1.5) ctx.fillRect(lx, 4.0, 1.0, 0.8);
  }
}

/**
 * Renderuje stope obuwia w ukladzie wspolrzednych stopy (foot frame: ik.footX, ik.footY, effAnkle, facing)
 * z opcjonalnym zginaniem palcow / przegubu srodstopia (flexAngle > 0).
 */
export function drawFootwear(ctx, style = 'combat_boots', color = '#18181b', isFrontLeg = true, muscle = 1.0, isSculpted = false, v = {}, flexAngle = 0) {
  const sizeScale = isSculpted ? muscle * 0.95 : muscle;
  const bootLen = 10.6 * sizeScale;
  const pal = getShoesPalette(color || v.shoesColor || '#18181b');
  const bCol = color || v.shoesColor || '#18181b';

  const flex = (typeof flexAngle === 'number' && flexAngle > 0.03)
    ? Math.min(1.15, flexAngle)
    : 0;

  if (flex > 0) {
    // Przegub srodstopia (metatarsal pivot) na linii styku podeszwy z podlozem:
    // zachowana dokladna geometria osadzenia podeszwy przy zgieciu palcow
    const hingeX = 3.6 * sizeScale;
    const solePivotY = 4.1;
    const soleCol = (style === 'sneakers' || style === 'hitops') ? '#e4e4e7' : '#0c1117';

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-8.0, -8.0);
    ctx.lineTo(hingeX - 0.1, -8.0);
    ctx.lineTo(hingeX + 0.05, solePivotY + 0.55);
    ctx.lineTo(hingeX - 0.55, solePivotY + 1.45);
    ctx.lineTo(-8.0, solePivotY + 2.2);
    ctx.closePath();
    ctx.clip();
    drawFootwearShape(ctx, style, color, isFrontLeg, muscle, isSculpted, v, bootLen, pal, bCol, bCol);
    ctx.restore();

    ctx.fillStyle = isFrontLeg ? bCol : pal.dark;
    ctx.beginPath();
    ctx.arc(hingeX - 0.15, 1.35, 2.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = soleCol;
    ctx.beginPath();
    ctx.arc(hingeX - 0.05, solePivotY - 0.9, 1.15, 0, Math.PI * 2);
    ctx.fill();

    const upperTuck = Math.min(0.85, flex * 0.65);
    ctx.save();
    ctx.translate(hingeX, solePivotY);
    ctx.rotate(-flex);
    ctx.translate(-hingeX, -solePivotY);
    ctx.beginPath();
    ctx.moveTo(hingeX + upperTuck, -8.0);
    ctx.lineTo(bootLen + 5.0, -8.0);
    ctx.lineTo(bootLen + 5.0, solePivotY + 2.4);
    ctx.lineTo(hingeX - 0.2, solePivotY + 2.4);
    ctx.lineTo(hingeX - 0.2, solePivotY - 1.5);
    ctx.closePath();
    ctx.clip();
    drawFootwearShape(ctx, style, color, isFrontLeg, muscle, isSculpted, v, bootLen, pal, bCol, bCol);
    ctx.restore();

    if (flex > 0.06) {
      const foldAlpha = Math.min(1.0, (flex - 0.06) / 0.24);
      const lutIdx = Math.max(0, Math.min(16, Math.round(foldAlpha * 16)));
      const creaseX = hingeX - 0.35;
      const creaseY = -1.6;
      ctx.strokeStyle = _CREASE_LIGHT_LUT[lutIdx];
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(creaseX - 0.5, creaseY + 0.3);
      ctx.lineTo(creaseX + 0.4, creaseY + 2.6);
      ctx.stroke();

      ctx.strokeStyle = _CREASE_DARK_LUT[lutIdx];
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(creaseX + 0.5, creaseY + 0.4);
      ctx.lineTo(creaseX + 1.4, creaseY + 2.7);
      ctx.stroke();
    }
  } else {
    drawFootwearShape(ctx, style, color, isFrontLeg, muscle, isSculpted, v, bootLen, pal, bCol, bCol);
  }

  // DYSZA BUTA ODRZUTOWEGO (ROCKET BOOTS DLA KLASY STRIKER)
  if (v && v.hasRocketBoots === true) {
    const bootSkin = v.bootsSkin;
    const isHermes = (bootSkin === 'hermes_boots' || bootSkin === 'ronin_boots');
    const thrusterColor = bootSkin === 'ronin_boots'
      ? '#ff5c18'
      : (isHermes ? '#eab308' : (v.jetpackColor || '#00e5ff'));
    ctx.save();
    ctx.fillStyle = isHermes ? '#1b2230' : '#262f3b';
    ctx.strokeStyle = bootSkin === 'ronin_boots'
      ? '#ff8a00'
      : (isHermes ? '#f5c451' : _SHOE_OUTLINE);
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.rect(-5.8, -0.4, 1.8, 2.6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#181e26';
    ctx.beginPath();
    ctx.moveTo(-5.8, -0.2);
    ctx.lineTo(-7.2, -0.7);
    ctx.lineTo(-7.2, 2.5);
    ctx.lineTo(-5.8, 2.0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = _SHOE_OUTLINE;
    ctx.stroke();

    ctx.fillStyle = thrusterColor;
    ctx.fillRect(-7.0, 0.2, 1.0, 1.4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-6.8, 0.4, 0.6, 1.0);

    const isThrusting = !!(v.bootsDashing || v.bootsCharging);
    if (isThrusting) {
      const flamePal = getJetpackFlamePalette(thrusterColor);
      const isDash = !!v.bootsDashing;
      _bootPlumeOpts.length = isDash ? 15.0 : (v.bootsCharging ? 8.0 : 11.0);
      drawJetpackThrustPlume(
        ctx,
        -7.2,
        0.9,
        2.8,
        Math.PI,
        isDash ? 1.2 : 1.0,
        flamePal,
        _bootPlumeOpts
      );
    }
    ctx.restore();
  }

  // Legendarne skrzydelka przy kostkach dla butow (Serafin / Cyber-Ronin)
  if (v && (v.bootsSkin === 'hermes_boots' || v.bootsSkin === 'ronin_boots')) {
    drawHermesAnkleWings(ctx, v, isFrontLeg);
  }
}

/**
 * Renderuje podgląd buta na kafelku w Kreatorze Postaci (68x68 px)
 */
export function drawShoesPreview(
  ctx,
  canvasW,
  canvasH,
  styleId = 'combat_boots',
  color = '#18181b',
  visuals = {}
) {
  if (!ctx) return;
  ctx.clearRect(0, 0, canvasW, canvasH);

  const pal = getShoesPalette(color || '#18181b');
  const bCol = color || '#18181b';

  ctx.save();
  // Centrowanie i dopasowanie skali w okienku kafelka
  ctx.translate(canvasW * 0.45, canvasH * 0.54);
  const scale = Math.min(canvasW, canvasH) / 38.0;
  ctx.scale(scale, scale);

  const shoeGrad = ctx.createLinearGradient(-5.0, -10.0, 10.0, 6.0);
  shoeGrad.addColorStop(0.0, pal.light);
  shoeGrad.addColorStop(0.45, bCol);
  shoeGrad.addColorStop(1.0, pal.dark);

  if (styleId === 'combat_boots') {
    // 1. Ciężkie Buty Desantowe
    // Cholewka
    ctx.fillStyle = shoeGrad;
    ctx.beginPath();
    ctx.moveTo(-3.4, -9.0); ctx.lineTo(1.8, -9.0); ctx.lineTo(2.4, -2.5); ctx.lineTo(-4.0, -2.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 1.0; ctx.stroke();

    // Wałek kołnierza
    ctx.fillStyle = '#27272a';
    ctx.fillRect(-3.6, -9.8, 5.6, 1.4);
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.7; ctx.strokeRect(-3.6, -9.8, 5.6, 1.4);

    // Stopa
    ctx.beginPath();
    ctx.moveTo(-4.0, -2.5);
    ctx.lineTo(2.4, -2.5);
    ctx.quadraticCurveTo(4.5, -1.0, 8.2, 3.2);
    ctx.lineTo(8.2, 4.8);
    ctx.lineTo(-4.2, 4.8);
    ctx.quadraticCurveTo(-4.5, 2.2, -4.0, -2.5);
    ctx.closePath();
    ctx.fillStyle = shoeGrad; ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 1.0; ctx.stroke();

    // Sznurowanie
    ctx.fillStyle = '#71717a';
    ctx.fillRect(1.5, -6.5, 0.9, 0.7);
    ctx.fillRect(1.8, -4.2, 0.9, 0.7);
    ctx.fillRect(2.2, -2.0, 0.9, 0.7);
    ctx.fillRect(3.4, 0.2, 0.9, 0.7);

    // Podeszwa z wycięciem
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.moveTo(-4.6, 4.8); ctx.lineTo(8.4, 4.8); ctx.lineTo(8.0, 7.4); ctx.lineTo(3.0, 7.4);
    ctx.lineTo(2.4, 6.4); ctx.lineTo(-0.2, 6.4); ctx.lineTo(-0.6, 7.4); ctx.lineTo(-4.6, 7.4);
    ctx.closePath(); ctx.fill();

    // Ząbki
    ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-3.5, 6.8); ctx.lineTo(-3.5, 8.0);
    ctx.moveTo(-1.8, 6.8); ctx.lineTo(-1.8, 8.0);
    ctx.moveTo(4.0, 6.8); ctx.lineTo(4.0, 8.0);
    ctx.moveTo(6.0, 6.8); ctx.lineTo(6.0, 8.0);
    ctx.stroke();

  } else if (styleId === 'sneakers') {
    // 2. Niskie Sneakersy
    // Skarpetka
    ctx.fillStyle = '#e4e4e7';
    ctx.fillRect(-2.8, -5.5, 4.2, 1.8);
    ctx.strokeStyle = '#71717a'; ctx.lineWidth = 0.6; ctx.strokeRect(-2.8, -5.5, 4.2, 1.8);

    // Niski kołnierz
    ctx.fillStyle = '#27272a';
    ctx.beginPath();
    ctx.moveTo(-3.2, -4.0); ctx.lineTo(1.4, -4.0); ctx.lineTo(2.0, -1.0); ctx.lineTo(-3.6, -1.0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.8; ctx.stroke();

    // Stopa
    ctx.beginPath();
    ctx.moveTo(-3.6, -1.0);
    ctx.lineTo(1.8, -1.0);
    ctx.quadraticCurveTo(4.2, 0.6, 8.0, 3.6);
    ctx.lineTo(8.0, 5.2);
    ctx.lineTo(-3.8, 5.2);
    ctx.quadraticCurveTo(-4.2, 2.8, -3.6, -1.0);
    ctx.closePath();
    ctx.fillStyle = shoeGrad; ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.95; ctx.stroke();

    // Fala / pasek boczny
    ctx.strokeStyle = pal.accent; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2.6, 2.5); ctx.quadraticCurveTo(0.0, 1.8, 5.8, 4.2);
    ctx.stroke();

    // Sznurowanie sportowe
    ctx.strokeStyle = '#e4e4e7'; ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(1.6, -0.6); ctx.lineTo(2.8, -0.2);
    ctx.moveTo(2.4, 0.6); ctx.lineTo(3.8, 1.0);
    ctx.moveTo(3.6, 1.8); ctx.lineTo(5.0, 2.2);
    ctx.stroke();

    // Płaska podeszwa miejska
    ctx.fillStyle = '#e4e4e7';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-4.0, 5.0, 12.2, 2.0, 0.5);
    else ctx.rect(-4.0, 5.0, 12.2, 2.0);
    ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.8; ctx.stroke();

    // Pinstripe
    ctx.strokeStyle = '#18181b'; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(-3.8, 5.8); ctx.lineTo(8.0, 5.8); ctx.stroke();

  } else if (styleId === 'cleats') {
    // 3. Korki Bojowe
    // Kołnierz skarpety
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.moveTo(-3.0, -5.0); ctx.lineTo(1.2, -5.0); ctx.lineTo(1.8, -1.8); ctx.lineTo(-3.4, -1.8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.8; ctx.stroke();

    // Opływowa stopa
    ctx.beginPath();
    ctx.moveTo(-3.4, -1.8);
    ctx.lineTo(1.8, -1.8);
    ctx.quadraticCurveTo(4.6, -0.2, 8.6, 3.8);
    ctx.lineTo(8.6, 5.0);
    ctx.lineTo(-3.6, 5.0);
    ctx.quadraticCurveTo(-4.0, 2.5, -3.4, -1.8);
    ctx.closePath();
    ctx.fillStyle = shoeGrad; ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.95; ctx.stroke();

    // Żebra strefy uderzenia Predator
    ctx.strokeStyle = pal.accent; ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(3.2, 0.2); ctx.lineTo(4.4, 1.2);
    ctx.moveTo(4.2, 1.2); ctx.lineTo(5.4, 2.2);
    ctx.moveTo(5.2, 2.2); ctx.lineTo(6.4, 3.2);
    ctx.stroke();

    // Błysk prędkości
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(-2.0, 3.0); ctx.quadraticCurveTo(1.5, 2.0, 6.8, 4.2); ctx.stroke();

    // Płyta podeszwy
    ctx.fillStyle = '#09090b';
    ctx.fillRect(-3.8, 5.0, 12.4, 0.8);

    // Kołki / korki piłkarskie
    ctx.fillStyle = '#71717a';
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.55;
    const drawStud = (sx) => {
      ctx.beginPath();
      ctx.moveTo(sx - 0.4, 5.8); ctx.lineTo(sx + 0.4, 5.8);
      ctx.lineTo(sx + 0.2, 7.8); ctx.lineTo(sx - 0.2, 7.8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    };
    drawStud(-2.8); drawStud(-0.8); drawStud(4.6); drawStud(6.8);

  } else if (styleId === 'hitops') {
    // 4. Wysokie Trampki Hi-Top
    // Wysoka cholewka
    ctx.fillStyle = shoeGrad;
    ctx.beginPath();
    ctx.moveTo(-3.4, -10.0); ctx.lineTo(1.8, -10.0); ctx.lineTo(2.2, -2.0); ctx.lineTo(-3.8, -2.0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.95; ctx.stroke();

    // Okrągła naszywka All-Star
    ctx.fillStyle = '#e4e4e7';
    ctx.beginPath(); ctx.arc(-0.8, -6.5, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.5; ctx.stroke();
    ctx.fillStyle = '#991b1b';
    ctx.beginPath(); ctx.arc(-0.8, -6.5, 0.6, 0, Math.PI * 2); ctx.fill();

    // Stopa
    ctx.beginPath();
    ctx.moveTo(-3.8, -2.0);
    ctx.lineTo(2.2, -2.0);
    ctx.quadraticCurveTo(4.4, -0.6, 8.0, 3.4);
    ctx.lineTo(8.0, 4.8);
    ctx.lineTo(-4.0, 4.8);
    ctx.quadraticCurveTo(-4.4, 2.5, -3.8, -2.0);
    ctx.closePath();
    ctx.fillStyle = shoeGrad; ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.95; ctx.stroke();

    // Biały gumowy nosek
    ctx.fillStyle = '#e4e4e7';
    ctx.beginPath();
    ctx.moveTo(5.4, 1.8);
    ctx.quadraticCurveTo(7.6, 2.8, 8.0, 3.6);
    ctx.lineTo(8.0, 4.8); ctx.lineTo(5.4, 4.8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.75; ctx.stroke();

    // Wysokie sznurowanie
    ctx.strokeStyle = '#e4e4e7'; ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(1.4, -8.2); ctx.lineTo(2.4, -8.0);
    ctx.moveTo(1.6, -6.0); ctx.lineTo(2.6, -5.8);
    ctx.moveTo(1.8, -3.8); ctx.lineTo(2.8, -3.6);
    ctx.moveTo(2.4, -1.6); ctx.lineTo(3.6, -1.2);
    ctx.moveTo(3.4, 0.6); ctx.lineTo(4.6, 1.0);
    ctx.stroke();

    // Gruba wulkanizowana biała podeszwa z paskiem
    ctx.fillStyle = '#e4e4e7';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-4.2, 4.8, 12.4, 2.2, 0.4);
    else ctx.rect(-4.2, 4.8, 12.4, 2.2);
    ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.8; ctx.stroke();

    ctx.strokeStyle = '#18181b'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(-4.0, 5.8); ctx.lineTo(8.0, 5.8); ctx.stroke();

  } else {
    // 5. Wysokie Glany z Klamrami
    // Bardzo wysoka cholewa
    ctx.fillStyle = shoeGrad;
    ctx.beginPath();
    ctx.moveTo(-3.6, -12.5); ctx.lineTo(2.0, -12.5); ctx.lineTo(2.4, -2.5); ctx.lineTo(-4.2, -2.5);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 1.05; ctx.stroke();

    // Pasy z klamrami
    ctx.fillStyle = '#09090b';
    ctx.fillRect(-3.8, -11.0, 6.0, 1.5);
    ctx.fillRect(-4.0, -7.5, 6.2, 1.5);

    // Klamry
    ctx.fillStyle = '#a1a1aa';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(0.8, -11.2, 1.8, 1.9, 0.3);
      ctx.roundRect(1.0, -7.7, 1.8, 1.9, 0.3);
    } else {
      ctx.rect(0.8, -11.2, 1.8, 1.9);
      ctx.rect(1.0, -7.7, 1.8, 1.9);
    }
    ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.6; ctx.stroke();

    // Stopa
    ctx.beginPath();
    ctx.moveTo(-4.2, -2.5);
    ctx.lineTo(2.4, -2.5);
    ctx.quadraticCurveTo(4.6, -1.0, 8.2, 3.2);
    ctx.lineTo(8.2, 4.6);
    ctx.lineTo(-4.4, 4.6);
    ctx.quadraticCurveTo(-4.6, 2.2, -4.2, -2.5);
    ctx.closePath();
    ctx.fillStyle = shoeGrad; ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 1.05; ctx.stroke();

    // Pas podbicia z klamrą
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 2.0; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-2.0, 0.5); ctx.lineTo(4.5, 2.8); ctx.stroke();

    ctx.fillStyle = '#a1a1aa';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(1.2, 0.8, 1.8, 1.8, 0.3);
    else ctx.rect(1.2, 0.8, 1.8, 1.8);
    ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.55; ctx.stroke();

    // Stalowe okucie noska
    ctx.fillStyle = '#27272a';
    ctx.beginPath();
    ctx.moveTo(5.8, 1.8); ctx.quadraticCurveTo(8.2, 3.8, 8.2, 4.6); ctx.lineTo(5.8, 4.6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#09090b'; ctx.lineWidth = 0.7; ctx.stroke();

    // Masywna podeszwa commando z obcasem
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.moveTo(-4.8, 4.6); ctx.lineTo(8.4, 4.6); ctx.lineTo(8.0, 7.6); ctx.lineTo(2.8, 7.6);
    ctx.lineTo(2.2, 6.4); ctx.lineTo(-0.4, 6.4); ctx.lineTo(-0.8, 7.6); ctx.lineTo(-4.8, 7.6);
    ctx.closePath(); ctx.fill();

    // Głęboki bieżnik
    ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-3.8, 7.0); ctx.lineTo(-3.8, 8.4);
    ctx.moveTo(-2.0, 7.0); ctx.lineTo(-2.0, 8.4);
    ctx.moveTo(3.8, 7.0); ctx.lineTo(3.8, 8.4);
    ctx.moveTo(5.8, 7.0); ctx.lineTo(5.8, 8.4);
    ctx.moveTo(7.4, 7.0); ctx.lineTo(7.4, 8.4);
    ctx.stroke();
  }

  ctx.restore();
}
