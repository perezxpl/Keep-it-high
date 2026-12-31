// =========================================================================
// PLAYER/MASK.JS - SYSTEM MASEK, OKULARÓW I AKCESORIÓW TWARZY
// Zarządza stylami masek (chusta shemagh, ciemne okulary, muchy, czaszka Ghost,
// maska gazowa, maska hokejowa, balistyczna, Oni, respirator)
// oraz ich renderowaniem na profilu postaci i w Kreatorze.
// =========================================================================

import {
  DEFAULT_VISUALS,
  getHairPalette,
  drawCharacterHairProfile,
  drawCharacterHairOverEarProfile
} from './hair.js';
import { drawCharacterFacialHairProfile } from './facialHair.js';
import { drawCharacterHeadgearProfile } from './headgear.js';

const _MASK_OUTLINE = '#0c1117';
const _MASK_SEAM = 'rgba(10, 14, 20, 0.52)';
const _MASK_CEL = 'rgba(5, 8, 14, 0.22)';
const _MASK_RIM = 'rgba(255, 255, 255, 0.15)';
const _HOCKEY_HOLES = [
  5.6, -0.6,
  5.2, 0.4,
  4.8, 1.4,
  4.2, 2.4,
  3.6, 3.4,
  3.6, 1.6,
  2.8, 2.6
];

export const MASK_STYLE_LIST = [
  'none',         // 1. Brak maski / czysta twarz
  'shades_dark',  // 2. Ciemne okulary przeciwsłoneczne (Black Tactical Shades)
  'shades_fly',   // 3. Okulary "muchy" z lekko przezroczystymi szkłami (Oversized Bug-Eye Shades)
  'shemagh',      // 4. Chusta taktyczna / Arafatka
  'skull',        // 5. Półmaska neoprenowa z czaszką (Ghost Skull Half-Mask)
  'gasmask',      // 6. Maska gazowa SAS (Tactical Gas Mask)
  'hockey',       // 7. Maska hokejowa slashera (Hockey Slasher Mask)
  'ballistic',    // 8. Maska balistyczna kevlarowa (Ballistic Face Mask)
  'oni',          // 9. Cyber-Samuraj / Maska Oni (Menpo Half-Mask)
  'respirator'    // 10. Podwójny respirator neoprenowy (Dual-Valve Smog Respirator)
];

export const MASK_COLOR_LIST = [
  '#18181b', // 1. Taktyczna czerń / Onyx
  '#3f4a3c', // 2. Oliwkowa zieleń (Olive Drab / Ranger Green)
  '#5c4a38', // 3. Coyote Brown / Khaki
  '#7f1d1d', // 4. Bordowy / Karmazynowy
  '#1e293b', // 5. Ciemny granat (Navy / SWAT)
  '#475569', // 6. Stalowoszary (Urban Grey)
  '#a16207', // 7. Pustynny piaskowy (Desert Tan)
  '#e2e8f0'  // 8. Arktyczny biały / Śnieżny kamuflaż
];

/**
 * Sprawdza, czy dany styl maski obsługuje dynamiczny wybór koloru z palety
 */
export function doesMaskSupportColor(styleId = 'none') {
  const clean = String(styleId || 'none').toLowerCase();
  return clean === 'shemagh' || clean === 'respirator';
}

/**
 * Zwraca paletę odcieni dla koloru maski
 */
const _maskPaletteCache = new Map();

export function getMaskPalette(hexColor = '#18181b') {
  const key = (typeof hexColor === 'string' && hexColor.length > 0) ? hexColor : '#18181b';
  const cached = _maskPaletteCache.get(key);
  if (cached) return cached;

  const clean = key.trim().replace('#', '');
  const num = parseInt(clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean.padEnd(6, '0'), 16) || 0x18181b;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;

  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const rgb = (rr, gg, bb) => `rgb(${clamp(rr)}, ${clamp(gg)}, ${clamp(bb)})`;
  const rgba = (rr, gg, bb, a) => `rgba(${clamp(rr)}, ${clamp(gg)}, ${clamp(bb)}, ${a})`;

  const pal = {
    base: rgb(r, g, b),
    dark: rgb(r * 0.58, g * 0.58, b * 0.58),
    deep: rgb(r * 0.32, g * 0.32, b * 0.32),
    light: rgb(r + (255 - r) * 0.30 + 12, g + (255 - g) * 0.30 + 12, b + (255 - b) * 0.30 + 12),
    highlight: rgba(Math.min(255, r + 75), Math.min(255, g + 75), Math.min(255, b + 75), 0.38)
  };
  if (_maskPaletteCache.size < 64) _maskPaletteCache.set(key, pal);
  return pal;
}

/**
 * Rysuje maske / okulary na profilu glowy postaci w grze i w kreatorze (ZERO gradientow, ZERO alokacji).
 */
export function drawCharacterMaskProfile(
  ctx,
  p,
  v,
  hasHelmet = false,
  currentFacingDir = 1,
  torsoTilt = 0,
  headPitch = 0
) {
  const rawStyle = String((v && v.maskStyle) || 'none').toLowerCase();
  const style = (rawStyle === 'brak' || rawStyle === 'shaved') ? 'none' : rawStyle;
  if (style === 'none') return;

  const colorHex = (v && v.maskColor) || '#18181b';
  const pal = getMaskPalette(colorHex);
  const maskFill = pal.base;

  ctx.save();

  if (style === 'shemagh') {
    // 1. CHUSTA TAKTYCZNA / SHEMAGH
    ctx.beginPath();
    ctx.moveTo(4.6, -1.6);
    ctx.lineTo(6.8, -1.0);
    ctx.lineTo(5.8, 1.2);
    ctx.lineTo(5.6, 3.2);
    ctx.lineTo(4.8, 5.2);
    ctx.lineTo(3.6, 8.2);
    ctx.quadraticCurveTo(0.2, 8.8, -2.8, 8.4);
    ctx.lineTo(-4.4, 5.0);
    ctx.lineTo(-4.2, 1.8);
    ctx.quadraticCurveTo(-1.0, -0.2, 1.2, -1.4);
    ctx.closePath();
    ctx.fillStyle = maskFill;
    ctx.fill();
    ctx.fillStyle = _MASK_CEL;
    ctx.beginPath();
    ctx.moveTo(-4.2, 1.8);
    ctx.lineTo(-4.4, 5.0);
    ctx.lineTo(-2.8, 8.4);
    ctx.lineTo(0.6, 8.4);
    ctx.lineTo(-0.4, 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = _MASK_OUTLINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(4.6, -1.6);
    ctx.lineTo(6.8, -1.0);
    ctx.lineTo(5.8, 1.2);
    ctx.lineTo(5.6, 3.2);
    ctx.lineTo(4.8, 5.2);
    ctx.lineTo(3.6, 8.2);
    ctx.quadraticCurveTo(0.2, 8.8, -2.8, 8.4);
    ctx.lineTo(-4.4, 5.0);
    ctx.lineTo(-4.2, 1.8);
    ctx.quadraticCurveTo(-1.0, -0.2, 1.2, -1.4);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = _MASK_SEAM;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(1.2, -1.4);
    ctx.quadraticCurveTo(3.2, 1.2, 4.8, 4.0);
    ctx.moveTo(-1.8, 1.2);
    ctx.quadraticCurveTo(1.0, 3.8, 2.8, 7.2);
    ctx.moveTo(-3.2, 4.0);
    ctx.quadraticCurveTo(-0.8, 5.6, 1.0, 8.0);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let sy = 0; sy <= 6.5; sy += 1.8) {
      ctx.moveTo(0.5, sy);
      ctx.lineTo(3.5, sy + 1.2);
      ctx.moveTo(-2.5, sy + 1.0);
      ctx.lineTo(0.5, sy + 2.2);
    }
    ctx.stroke();

  } else if (style === 'shades_dark') {
    // 2. CIEMNE OKULARY TAKTYCZNE (podwojny ukosny blik + ostra ramka)
    ctx.strokeStyle = _MASK_OUTLINE;
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2.2, -2.4);
    ctx.lineTo(-2.8, -1.4);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(1.1, -3.25);
    ctx.lineTo(4.75, -3.25);
    ctx.quadraticCurveTo(5.25, -3.1, 5.05, -1.4);
    ctx.quadraticCurveTo(4.7, -0.6, 3.2, -0.8);
    ctx.quadraticCurveTo(1.4, -0.9, 1.1, -2.0);
    ctx.closePath();
    ctx.fillStyle = '#0c1117';
    ctx.fill();
    ctx.strokeStyle = '#05080c';
    ctx.lineWidth = 1.05;
    ctx.stroke();

    // Ciemne szklo balistyczne (plaski kolor + podwojny ukosny blik)
    ctx.beginPath();
    ctx.moveTo(1.55, -2.9);
    ctx.lineTo(4.45, -2.9);
    ctx.quadraticCurveTo(4.75, -2.9, 4.65, -1.6);
    ctx.quadraticCurveTo(4.3, -1.0, 3.2, -1.1);
    ctx.quadraticCurveTo(1.7, -1.1, 1.55, -2.0);
    ctx.closePath();
    ctx.fillStyle = '#141c28';
    ctx.fill();

    // Czysty podwojny ukosny blik na szkle
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(2.0, -2.85);
    ctx.lineTo(3.45, -1.2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(3.1, -2.85);
    ctx.lineTo(4.25, -1.55);
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(1.75, -2.6, 0.35, 0, Math.PI * 2);
    ctx.fill();

  } else if (style === 'shades_fly') {
    // 3. OKULARY "MUCHY" (plaskie polprzezroczyste szklo + podwojny ukosny blik)
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 0.85;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2.0, -2.3);
    ctx.lineTo(-2.6, -1.3);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(1.0, -3.6);
    ctx.quadraticCurveTo(3.2, -4.0, 5.4, -3.4);
    ctx.quadraticCurveTo(5.9, -1.8, 5.2, -0.4);
    ctx.quadraticCurveTo(3.8, 0.3, 2.0, -0.2);
    ctx.quadraticCurveTo(0.6, -0.8, 1.0, -3.6);
    ctx.closePath();
    ctx.fillStyle = 'rgba(24, 34, 48, 0.56)';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Podwojny ukosny blik na soczewce
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(1.85, -3.45);
    ctx.lineTo(3.9, -0.75);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(3.1, -3.45);
    ctx.lineTo(4.75, -1.3);
    ctx.stroke();

  } else if (style === 'skull') {
    // 4. POLMASKA NEOPRENOWA Z CZASZKA (Ghost Skull Half-Mask)
    ctx.beginPath();
    ctx.moveTo(4.6, -2.0);
    ctx.lineTo(6.8, -1.0);
    ctx.lineTo(5.8, 1.4);
    ctx.lineTo(5.4, 3.0);
    ctx.lineTo(4.6, 5.0);
    ctx.quadraticCurveTo(1.6, 5.2, -0.8, 4.4);
    ctx.quadraticCurveTo(-2.8, 2.0, -2.2, 0.4);
    ctx.quadraticCurveTo(0.0, -0.8, 1.6, -1.6);
    ctx.closePath();
    ctx.fillStyle = '#181e26';
    ctx.fill();
    ctx.strokeStyle = _MASK_OUTLINE;
    ctx.lineWidth = 1.45;
    ctx.stroke();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(1.6, -1.6);
    ctx.lineTo(4.6, -2.0);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(4.6, -1.2);
    ctx.lineTo(6.4, -0.8);
    ctx.lineTo(5.4, 0.4);
    ctx.lineTo(3.8, 0.0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(4.2, 0.8, 1.6, 0.9);
    ctx.fillRect(4.0, 1.9, 1.5, 0.9);

    ctx.strokeStyle = _MASK_OUTLINE;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(4.2, 1.7); ctx.lineTo(5.8, 1.7);
    ctx.moveTo(4.6, 0.8); ctx.lineTo(4.6, 2.8);
    ctx.moveTo(5.1, 0.8); ctx.lineTo(5.1, 2.8);
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(3.6, 2.6);
    ctx.lineTo(4.8, 2.8);
    ctx.lineTo(4.2, 4.4);
    ctx.lineTo(2.8, 4.0);
    ctx.closePath();
    ctx.fill();

  } else if (style === 'gasmask') {
    // 5. MASKA GAZOWA SAS
    ctx.beginPath();
    ctx.moveTo(4.4, -4.6);
    ctx.lineTo(7.2, -0.8);
    ctx.lineTo(5.8, 1.8);
    ctx.lineTo(5.6, 3.4);
    ctx.lineTo(4.6, 5.2);
    ctx.lineTo(0.0, 4.8);
    ctx.quadraticCurveTo(-2.8, 2.2, -2.4, -1.8);
    ctx.quadraticCurveTo(0.0, -4.2, 4.4, -4.6);
    ctx.closePath();
    ctx.fillStyle = '#141920';
    ctx.fill();
    ctx.strokeStyle = _MASK_OUTLINE;
    ctx.lineWidth = 1.55;
    ctx.stroke();

    ctx.strokeStyle = '#262f3b';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-1.8, -3.2); ctx.lineTo(-4.6, -2.6);
    ctx.moveTo(-2.2, 1.8);  ctx.lineTo(-4.4, 2.4);
    ctx.stroke();

    // Szklany wizjer z podwojnym ukosnym blikiem
    ctx.beginPath();
    ctx.ellipse(3.2, -2.0, 1.8, 1.5, 0.1, 0, Math.PI * 2);
    ctx.fillStyle = '#07241e';
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(2.1, -2.75);
    ctx.lineTo(3.55, -1.25);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    ctx.moveTo(3.05, -2.9);
    ctx.lineTo(4.2, -1.65);
    ctx.stroke();

    // Pochlaniacz / filtr boczny
    ctx.save();
    ctx.translate(6.2, 2.0);
    ctx.rotate(0.2);
    ctx.fillStyle = '#181e26';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(0, -1.6, 2.8, 3.2, 0.6);
    else ctx.rect(0, -1.6, 2.8, 3.2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.fillRect(2.3, -1.2, 0.5, 2.4);
    ctx.strokeStyle = _MASK_OUTLINE;
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(0.8, -1.2); ctx.lineTo(0.8, 1.2);
    ctx.moveTo(1.6, -1.2); ctx.lineTo(1.6, 1.2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#262f3b';
    ctx.beginPath();
    ctx.arc(5.0, 0.8, 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = _MASK_OUTLINE;
    ctx.lineWidth = 0.65;
    ctx.stroke();

  } else if (style === 'hockey') {
    // 6. MASKA HOKEJOWA SLASHER (zero alokacji tablicy otworow)
    ctx.beginPath();
    ctx.moveTo(4.2, -4.6);
    ctx.lineTo(7.2, -0.8);
    ctx.lineTo(6.2, 2.2);
    ctx.lineTo(4.6, 5.2);
    ctx.quadraticCurveTo(1.6, 4.4, 0.4, 2.2);
    ctx.quadraticCurveTo(0.2, -2.2, 4.2, -4.6);
    ctx.closePath();
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
    ctx.fillStyle = _MASK_CEL;
    ctx.beginPath();
    ctx.moveTo(2.4, -3.5);
    ctx.lineTo(2.8, 4.6);
    ctx.quadraticCurveTo(1.2, 4.0, 0.4, 2.2);
    ctx.quadraticCurveTo(0.2, -1.8, 2.4, -3.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = _MASK_OUTLINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(4.2, -4.6);
    ctx.lineTo(7.2, -0.8);
    ctx.lineTo(6.2, 2.2);
    ctx.lineTo(4.6, 5.2);
    ctx.quadraticCurveTo(1.6, 4.4, 0.4, 2.2);
    ctx.quadraticCurveTo(0.2, -2.2, 4.2, -4.6);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = _MASK_OUTLINE;
    ctx.beginPath();
    ctx.ellipse(3.2, -2.1, 1.3, 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(3.6, -4.2);
    ctx.lineTo(4.4, -3.2);
    ctx.lineTo(2.8, -3.2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(4.6, -0.4);
    ctx.lineTo(3.6, 0.6);
    ctx.lineTo(4.8, 0.8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = _MASK_OUTLINE;
    for (let i = 0; i < _HOCKEY_HOLES.length; i += 2) {
      ctx.beginPath();
      ctx.arc(_HOCKEY_HOLES[i], _HOCKEY_HOLES[i + 1], 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#262f3b';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(1.2, -3.6); ctx.lineTo(-2.8, -2.2);
    ctx.moveTo(0.8, 1.4);  ctx.lineTo(-2.8, 0.8);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(1.2, -3.6, 0.4, 0, Math.PI * 2);
    ctx.arc(0.8, 1.4, 0.4, 0, Math.PI * 2);
    ctx.fill();

  } else if (style === 'ballistic') {
    // 7. MASKA BALISTYCZNA KEVLAROWA
    ctx.beginPath();
    ctx.moveTo(4.4, -4.8);
    ctx.lineTo(7.4, -0.8);
    ctx.lineTo(6.4, 1.6);
    ctx.lineTo(5.8, 3.6);
    ctx.lineTo(4.4, 5.4);
    ctx.lineTo(0.6, 4.4);
    ctx.quadraticCurveTo(-0.8, 0.0, 1.2, -3.6);
    ctx.closePath();
    ctx.fillStyle = '#262f3b';
    ctx.fill();
    ctx.strokeStyle = _MASK_RIM;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(4.4, -4.5);
    ctx.lineTo(7.1, -0.85);
    ctx.stroke();
    ctx.strokeStyle = _MASK_OUTLINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(4.4, -4.8);
    ctx.lineTo(7.4, -0.8);
    ctx.lineTo(6.4, 1.6);
    ctx.lineTo(5.8, 3.6);
    ctx.lineTo(4.4, 5.4);
    ctx.lineTo(0.6, 4.4);
    ctx.quadraticCurveTo(-0.8, 0.0, 1.2, -3.6);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#090d14';
    ctx.beginPath();
    ctx.moveTo(1.8, -2.6);
    ctx.lineTo(4.6, -2.5);
    ctx.lineTo(4.4, -1.8);
    ctx.lineTo(1.6, -1.9);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 0.55;
    ctx.stroke();

    ctx.strokeStyle = _MASK_SEAM;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(7.4, -0.8); ctx.lineTo(3.2, 0.2);
    ctx.moveTo(6.4, 1.6);  ctx.lineTo(2.4, 2.2);
    ctx.moveTo(4.4, 5.4);  ctx.lineTo(1.8, 3.4);
    ctx.stroke();

    ctx.fillStyle = _MASK_OUTLINE;
    ctx.beginPath();
    ctx.arc(2.0, -4.0, 0.4, 0, Math.PI * 2);
    ctx.arc(1.2, 3.8, 0.4, 0, Math.PI * 2);
    ctx.fill();

  } else if (style === 'oni') {
    // 8. CYBER-SAMURAJ / MASKA ONI
    ctx.beginPath();
    ctx.moveTo(4.6, -1.6);
    ctx.lineTo(7.0, -0.8);
    ctx.lineTo(6.4, 1.6);
    ctx.lineTo(5.8, 3.4);
    ctx.lineTo(4.6, 5.2);
    ctx.quadraticCurveTo(1.6, 5.0, -0.4, 3.8);
    ctx.quadraticCurveTo(-1.8, 1.2, 1.4, -1.2);
    ctx.closePath();
    ctx.fillStyle = '#7f1d1d';
    ctx.fill();
    ctx.strokeStyle = _MASK_OUTLINE;
    ctx.lineWidth = 1.45;
    ctx.stroke();

    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(1.4, -0.4, 0.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(4.6, 1.0);
    ctx.lineTo(5.6, 0.4);
    ctx.lineTo(4.8, 2.0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(4.0, 2.8);
    ctx.lineTo(5.2, 1.6);
    ctx.lineTo(4.6, 3.2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(6.4, -0.2);
    ctx.quadraticCurveTo(5.2, 0.8, 3.4, 0.4);
    ctx.stroke();

  } else if (style === 'respirator') {
    // 9. PODWOJNY RESPIRATOR NEOPRENOWY
    ctx.beginPath();
    ctx.moveTo(4.6, -1.8);
    ctx.lineTo(6.8, -1.0);
    ctx.lineTo(6.0, 1.6);
    ctx.lineTo(5.4, 3.4);
    ctx.lineTo(4.4, 5.0);
    ctx.quadraticCurveTo(1.4, 4.8, -0.6, 3.8);
    ctx.quadraticCurveTo(-1.8, 1.4, 1.2, -1.2);
    ctx.closePath();
    ctx.fillStyle = maskFill;
    ctx.fill();
    ctx.fillStyle = _MASK_CEL;
    ctx.fillRect(-0.8, 1.6, 4.2, 2.6);
    ctx.strokeStyle = _MASK_OUTLINE;
    ctx.lineWidth = 1.45;
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(5.4, -1.6, 1.2, 0.6);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 0.45;
    ctx.strokeRect(5.4, -1.6, 1.2, 0.6);

    ctx.fillStyle = '#181e26';
    ctx.beginPath();
    ctx.ellipse(3.8, 1.8, 1.1, 1.4, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    ctx.fillStyle = '#262f3b';
    ctx.beginPath();
    ctx.arc(3.8, 1.8, 0.55, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = _MASK_OUTLINE;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(1.2, -1.2); ctx.lineTo(-2.2, -0.6);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Renderuje samą głowę z wybraną maską, nakryciem głowy, fryzurą, zarostem i kolorami
 * na kafelku wyboru w Kreatorze Postaci (zakładka "MASKA").
 */
export function drawHeadMaskPreview(
  ctx,
  canvasW,
  canvasH,
  maskStyle = 'none',
  maskColor = '#18181b',
  headgearStyle = 'none',
  headgearColor = '#18181b',
  hairStyle = 'buzzcut',
  hairColor = '#18181b',
  beardStyle = 'clean',
  beardColor = '#18181b'
) {
  if (!ctx) return;
  ctx.clearRect(0, 0, canvasW, canvasH);

  const v = {
    ...DEFAULT_VISUALS,
    maskStyle,
    maskColor,
    headgearStyle,
    headgearColor,
    hairStyle,
    hairColor,
    beardStyle,
    beardColor
  };
  const hairPal = getHairPalette(hairColor);

  const tileDummy = {
    _isStaticTile: true
  };

  ctx.save();
  // Wyśrodkowanie głowy i popiersia
  ctx.translate(canvasW * 0.58, canvasH * 0.44);
  const scale = Math.min(canvasW, canvasH) / 32.0;
  ctx.scale(scale, scale);

  // 1. Szyja
  const neckGrad = ctx.createLinearGradient(-3.2, 0, 2.0, 0);
  neckGrad.addColorStop(0.0, v.skinDark);
  neckGrad.addColorStop(0.5, v.skinBack);
  neckGrad.addColorStop(1.0, v.skinMid);

  ctx.beginPath();
  ctx.moveTo(-3.0, 2.2);
  ctx.lineTo(-3.2, 7.6);
  ctx.quadraticCurveTo(-0.5, 8.4, 2.0, 7.6);
  ctx.lineTo(1.8, 3.2);
  ctx.closePath();
  ctx.fillStyle = neckGrad;
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Baza kołnierza koszulki (ramiona i klatka piersiowa pod szyją)
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(-6.5, 14.5);
  ctx.lineTo(-3.2, 7.6);
  ctx.quadraticCurveTo(-0.5, 8.8, 2.0, 7.6);
  ctx.lineTo(6.2, 14.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 0.95;
  ctx.stroke();

  // Ściągacz kołnierza wokół szyi
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-3.2, 7.6);
  ctx.quadraticCurveTo(-0.5, 9.2, 2.0, 7.6);
  ctx.stroke();

  // Cień pod żuchwą
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.beginPath();
  ctx.moveTo(-0.8, 3.2);
  ctx.lineTo(1.8, 3.8);
  ctx.lineTo(1.7, 5.4);
  ctx.lineTo(-0.8, 4.4);
  ctx.closePath();
  ctx.fill();

  // 2. Czaszka i profil twarzy
  const faceGrad = ctx.createLinearGradient(-5.0, 0, 7.0, 0);
  faceGrad.addColorStop(0.0, v.skinBack);
  faceGrad.addColorStop(0.5, v.skinMid);
  faceGrad.addColorStop(1.0, v.skinLight);

  ctx.beginPath();
  ctx.moveTo(-4.6, 2.5);
  ctx.quadraticCurveTo(-6.4, 0.2, -6.0, -2.8);
  ctx.quadraticCurveTo(-5.4, -7.2, -1.2, -7.2);
  ctx.quadraticCurveTo(2.8, -7.0, 4.2, -5.2);
  ctx.lineTo(4.4, -3.4);
  ctx.lineTo(6.8, -1.0);
  ctx.lineTo(5.1, -0.4);
  ctx.lineTo(5.5, 0.6);
  ctx.lineTo(4.9, 1.4);
  ctx.lineTo(5.3, 2.3);
  ctx.lineTo(4.3, 4.8);
  ctx.lineTo(0.2, 4.4);
  ctx.lineTo(-3.5, 3.8);
  ctx.closePath();
  ctx.fillStyle = faceGrad;
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  // 3. Ucho (ukrywane pod pełną kominiarką)
  if (headgearStyle !== 'balaclava') {
    ctx.fillStyle = v.skinBack;
    ctx.beginPath();
    ctx.ellipse(-2.6, -0.6, 1.6, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = v.skinDark;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(-2.5, -0.6, 1.1, 0.4 * Math.PI, 1.7 * Math.PI, false);
    ctx.stroke();
  }

  // 4. Zarost twarzy
  drawCharacterFacialHairProfile(ctx, v, false);

  // 5. Fryzura postaci
  drawCharacterHairProfile(ctx, tileDummy, v, 1, 0, 0, false);
  drawCharacterHairOverEarProfile(ctx, v, hairPal, false);

  // 6. Nakrycie głowy
  drawCharacterHeadgearProfile(ctx, tileDummy, v, false, 1, 0, 0);

  // 7. Oko i brew (zawsze rysowane pod ewentualnymi okularami lub maską)
  const eyeCenterX = 2.7;
  const eyeCenterY = -2.1;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(eyeCenterX, eyeCenterY, 1.5, 1.0, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(eyeCenterX + 0.55, eyeCenterY, 0.72, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(eyeCenterX + 0.52, eyeCenterY - 0.25, 0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = hairPal.dark;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(1.4, -3.3);
  ctx.lineTo(4.4, -3.5);
  ctx.stroke();

  // 8. MASKA LUB OKULARY (na wierzchu)
  drawCharacterMaskProfile(ctx, tileDummy, v, false, 1, 0, 0);

  ctx.restore();
}
