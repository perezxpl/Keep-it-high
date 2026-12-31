// =========================================================================
// PLAYER/HEADGEAR.JS - SYSTEM NAKRYĆ GŁOWY, PALET I PODGLĄDÓW KREATORA
// Zarządza stylami nakryć głowy (beret, czapka, kominiarka, bandana, boonie hat,
// shemagh, gogle) oraz ich renderowaniem na profilu postaci i w Kreatorze.
// =========================================================================

import {
  DEFAULT_VISUALS,
  getHairPalette,
  drawCharacterHairProfile,
  drawCharacterHairOverEarProfile,
  updateAndBuildHairChain,
  drawTaperedHairStrand,
  drawRibbonBluntStrand
} from './hair.js';
import { drawCharacterFacialHairProfile } from './facialHair.js';

export const HEADGEAR_STYLE_LIST = [
  'none',           // 1. Brak nakrycia (sama fryzura)
  'marcus_bandana', // 2. Chusta bojowa Gears / Marcus Fenix (ściśle opięty taktyczny do-rag z przeszyciami)
  'beret',          // 3. Wojskowy beret spadochroniarzy / komandosa (na bakier z orzełkiem)
  'cap',            // 4. Czapka z daszkiem wojskowa / Operator Patrol Cap (z rzepem Velcro)
  'balaclava',      // 5. Kominiarka taktyczna SpecOps (zakrywająca szyję i twarz)
  'bandana',        // 6. Bandana bojowa komandosa (opaska na czole z 2 powiewającymi końcami)
  'boonie',         // 7. Wojskowy kapelusz polowy Boonie Hat (szerokie rondo i taśma maskująca)
  'goggles'         // 8. Gogle balistyczne na czole (ze stylowym paskiem wokół głowy)
];

export const HEADGEAR_COLOR_LIST = [
  '#18181b', // 1. Taktyczna czerń / Onyx
  '#3f4a3c', // 2. Oliwkowa zieleń (Olive Drab / Ranger Green)
  '#5c4a38', // 3. Coyote Brown / Khaki
  '#7f1d1d', // 4. Bordowy / Karmazynowy (beret desantu)
  '#1e293b', // 5. Ciemny granat (Navy / SWAT)
  '#475569', // 6. Stalowoszary (Urban Grey)
  '#a16207', // 7. Pustynny piaskowy (Desert Tan)
  '#e2e8f0'  // 8. Arktyczny biały / Śnieżny kamuflaż
];

/**
 * Zwraca paletę odcieni dla koloru nakrycia głowy (baza, cienie, podświetlenia, lamówka)
 */
const _headgearPaletteCache = new Map();

export function getHeadgearPalette(hexColor = '#18181b') {
  const key = (typeof hexColor === 'string' && hexColor.length > 0) ? hexColor : '#18181b';
  const cached = _headgearPaletteCache.get(key);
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
    highlight: rgba(Math.min(255, r + 75), Math.min(255, g + 75), Math.min(255, b + 75), 0.38),
    trim: rgb(r * 0.40, g * 0.40, b * 0.40)
  };
  if (_headgearPaletteCache.size < 64) _headgearPaletteCache.set(key, pal);
  return pal;
}

/**
 * Renderuje wybrane nakrycie głowy na profilu postaci.
 *
 * Współrzędne twarzy w profilu:
 * - Czoło: (4.2, -5.2) do (4.4, -3.4)
 * - Nos: (6.8, -1.0)
 * - Oczy: (2.7, -2.1)
 * - Wargi/usta: (4.9, 1.4)
 * - Podbródek: (4.3, 4.8)
 * - Kąt żuchwy: (-3.5, 3.8)
 * - Ucho: (-2.6, -0.6), rX: 1.6, rY: 2.2
 * - Szczyt czaszki: (-1.2, -7.2)
 * - Potylica: (-5.4, -7.2) do (-6.0, -2.8)
 * - Kark: (-4.6, 2.5) do (-3.0, 2.2)
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {Object} p - obiekt gracza
 * @param {Object} v - właściwości wizualne gracza (visuals)
 * @param {boolean} hasHelmet - czy gracz posiada nałożony pancerz hełmu FAST
 */
export function drawCharacterHeadgearProfile(
  ctx,
  p,
  v,
  hasHelmet = false,
  currentFacingDir = 1,
  torsoTilt = 0,
  headPitch = 0
) {
  const rawHg = (v && v.headgearStyle) || 'none';
  if (rawHg === 'none' || rawHg === 'brak' || rawHg === 'shaved') return;
  const rawStyle = (typeof rawHg === 'string') ? rawHg.toLowerCase() : String(rawHg).toLowerCase();
  const style = (rawStyle === 'brak' || rawStyle === 'shaved') ? 'none' : rawStyle;
  if (style === 'none') return;

  // Jeśli gracz ma założony hełm pancerza FAST:
  // - kominiarka jest noszona POD hełmem i pozostaje widoczna na szyi/twarzy
  // - sztywne czapki, berety, kapelusze i gogle ustępują miejsca hełmowi balistycznemu
  if (hasHelmet && style !== 'balaclava') {
    return;
  }

  const colorHex = v.headgearColor || '#18181b';
  const pal = getHeadgearPalette(colorHex);
  const headFill = pal.base;
  const hgOutline = '#0c1117';
  const hgSeam = 'rgba(10, 14, 20, 0.52)';
  const hgCel = 'rgba(5, 8, 14, 0.22)';
  const hgRim = 'rgba(255, 255, 255, 0.16)';

  ctx.save();

  if (style === 'beret') {
    // 1. BERET WOJSKOWY (cel-shading + cien na czole + rim light)
    ctx.fillStyle = 'rgba(5, 8, 14, 0.24)';
    ctx.fillRect(0.2, -3.7, 4.1, 1.0);

    ctx.beginPath();
    ctx.moveTo(4.4, -4.6);
    ctx.quadraticCurveTo(0.0, -4.8, -6.0, -0.6);
    ctx.lineTo(-5.6, 0.4);
    ctx.quadraticCurveTo(0.0, -3.6, 4.4, -3.4);
    ctx.closePath();
    ctx.fillStyle = '#181e26';
    ctx.fill();
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-5.8, -0.1);
    ctx.quadraticCurveTo(-6.8, 0.6, -7.4, 2.2);
    ctx.moveTo(-5.8, 0.2);
    ctx.quadraticCurveTo(-6.4, 1.2, -6.8, 3.0);
    ctx.stroke();

    const traceBeret = () => {
      ctx.beginPath();
      ctx.moveTo(4.4, -4.6);
      ctx.quadraticCurveTo(5.4, -8.6, 1.6, -9.6);
      ctx.quadraticCurveTo(-4.8, -9.6, -6.8, -5.2);
      ctx.quadraticCurveTo(-7.2, -2.4, -6.0, -0.6);
      ctx.quadraticCurveTo(0.0, -4.8, 4.4, -4.6);
      ctx.closePath();
    };
    traceBeret();
    ctx.fillStyle = headFill;
    ctx.fill();

    // Tylny cien beretu
    ctx.fillStyle = hgCel;
    ctx.beginPath();
    ctx.moveTo(-0.5, -9.4);
    ctx.quadraticCurveTo(-4.8, -9.4, -6.8, -5.2);
    ctx.quadraticCurveTo(-7.2, -2.4, -6.0, -0.6);
    ctx.quadraticCurveTo(-3.2, -2.6, -0.5, -9.4);
    ctx.closePath();
    ctx.fill();

    // Rim light na przednim grzbiecie
    ctx.strokeStyle = hgRim;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(3.6, -7.8);
    ctx.quadraticCurveTo(1.6, -9.1, -1.2, -8.8);
    ctx.stroke();

    traceBeret();
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.55;
    ctx.stroke();

    ctx.strokeStyle = hgSeam;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-0.5, -9.4);
    ctx.quadraticCurveTo(-4.2, -8.0, -6.2, -4.2);
    ctx.stroke();

    // Orzelek / naszywka jednostki z przodu beretu
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(3.2, -7.2);
    ctx.lineTo(3.9, -5.6);
    ctx.lineTo(2.6, -5.8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 0.6;
    ctx.stroke();

    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(3.2, -6.4, 0.5, 0, Math.PI * 2);
    ctx.fill();

  } else if (style === 'cap') {
    // 2. CZAPKA Z DASZKIEM WOJSKOWA (Operator Patrol Cap z wyraznym daszkiem i cieniem na czolo)
    // Cien rzucany przez daszek na czolo
    ctx.fillStyle = 'rgba(5, 8, 14, 0.30)';
    ctx.beginPath();
    ctx.moveTo(4.2, -3.9);
    ctx.lineTo(1.2, -3.9);
    ctx.lineTo(1.0, -2.6);
    ctx.lineTo(4.3, -2.7);
    ctx.closePath();
    ctx.fill();

    const traceCapCrown = () => {
      ctx.beginPath();
      ctx.moveTo(4.4, -4.6);
      ctx.quadraticCurveTo(3.8, -8.9, -0.6, -9.0);
      ctx.quadraticCurveTo(-4.6, -9.0, -6.4, -5.2);
      ctx.quadraticCurveTo(-6.8, -2.6, -6.2, -0.4);
      ctx.quadraticCurveTo(-5.4, -1.8, -4.6, -1.4);
      ctx.quadraticCurveTo(0.0, -4.2, 4.0, -3.8);
      ctx.lineTo(4.4, -4.6);
      ctx.closePath();
    };

    traceCapCrown();
    ctx.fillStyle = headFill;
    ctx.fill();

    // Tylny cien korony
    ctx.fillStyle = hgCel;
    ctx.beginPath();
    ctx.moveTo(-1.0, -8.9);
    ctx.quadraticCurveTo(-4.6, -8.9, -6.4, -5.2);
    ctx.quadraticCurveTo(-6.8, -2.6, -6.2, -0.4);
    ctx.quadraticCurveTo(-5.4, -1.8, -4.6, -1.4);
    ctx.lineTo(-1.8, -3.5);
    ctx.closePath();
    ctx.fill();

    // Rim light na gornej krawedzi korony
    ctx.strokeStyle = hgRim;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(3.7, -5.4);
    ctx.quadraticCurveTo(3.2, -8.3, -0.6, -8.5);
    ctx.stroke();

    traceCapCrown();
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.55;
    ctx.stroke();

    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-6.2, -0.4);
    ctx.lineTo(-4.6, -1.4);
    ctx.stroke();

    ctx.fillStyle = pal.dark;
    ctx.beginPath();
    ctx.arc(-0.6, -9.0, 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Panel rzepu Velcro z przodu na morale patch
    ctx.fillStyle = '#181e26';
    ctx.fillRect(1.8, -7.5, 2.3, 2.2);
    ctx.strokeStyle = hgSeam;
    ctx.lineWidth = 0.65;
    ctx.strokeRect(1.8, -7.5, 2.3, 2.2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
    ctx.fillRect(2.3, -6.6, 1.2, 0.55);

    // Wyrazny, sztywny daszek taktyczny z cieniem spodu i gornej krawedzi
    ctx.beginPath();
    ctx.moveTo(4.3, -4.7);
    ctx.quadraticCurveTo(7.0, -4.65, 9.8, -3.55);
    ctx.lineTo(9.5, -2.6);
    ctx.quadraticCurveTo(6.4, -3.7, 3.7, -3.8);
    ctx.closePath();
    ctx.fillStyle = pal.dark;
    ctx.fill();
    ctx.fillStyle = 'rgba(5, 8, 14, 0.25)';
    ctx.fillRect(4.0, -3.6, 5.2, 0.7);
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.45;
    ctx.stroke();

    ctx.strokeStyle = hgRim;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(4.6, -4.35);
    ctx.quadraticCurveTo(6.9, -4.3, 9.3, -3.35);
    ctx.stroke();

  } else if (style === 'balaclava') {
    // 3. KOMINIARKA TAKTYCZNA (ZERO gradientow - plaski kolor + cel-shading + rim light)
    const traceBalaclava = () => {
      ctx.beginPath();
      ctx.moveTo(-3.6, 8.0);
      ctx.quadraticCurveTo(-4.8, 4.4, -4.8, 2.4);
      ctx.quadraticCurveTo(-6.8, 0.2, -6.5, -2.8);
      ctx.quadraticCurveTo(-5.8, -7.8, -1.2, -7.8);
      ctx.quadraticCurveTo(3.2, -7.6, 4.6, -5.2);
      ctx.lineTo(4.7, -3.6);
      ctx.lineTo(1.4, -3.5);
      ctx.quadraticCurveTo(0.4, -2.1, 1.4, -1.0);
      ctx.lineTo(4.8, -1.1);
      ctx.lineTo(7.0, -0.9);
      ctx.lineTo(5.3, 0.4);
      ctx.lineTo(5.6, 1.4);
      ctx.lineTo(5.1, 2.2);
      ctx.lineTo(5.5, 2.8);
      ctx.lineTo(4.5, 5.0);
      ctx.lineTo(2.2, 8.0);
      ctx.quadraticCurveTo(-0.6, 8.5, -3.6, 8.0);
      ctx.closePath();
    };

    traceBalaclava();
    ctx.fillStyle = headFill;
    ctx.fill();

    // Tylny cien potylicy i szyi
    ctx.fillStyle = hgCel;
    ctx.beginPath();
    ctx.moveTo(-3.6, 8.0);
    ctx.quadraticCurveTo(-4.8, 4.4, -4.8, 2.4);
    ctx.quadraticCurveTo(-6.8, 0.2, -6.5, -2.8);
    ctx.quadraticCurveTo(-5.8, -7.8, -1.2, -7.8);
    ctx.lineTo(-0.8, 8.2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = hgRim;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(0.4, -7.2);
    ctx.quadraticCurveTo(3.2, -7.0, 4.3, -4.8);
    ctx.stroke();

    traceBalaclava();
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.55;
    ctx.stroke();

    ctx.strokeStyle = hgSeam;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(4.7, -3.6);
    ctx.lineTo(1.4, -3.5);
    ctx.quadraticCurveTo(0.4, -2.1, 1.4, -1.0);
    ctx.lineTo(4.8, -1.1);
    ctx.stroke();

    ctx.strokeStyle = hgSeam;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(4.8, -1.1);
    ctx.lineTo(6.8, -0.9);
    ctx.lineTo(5.2, 2.0);
    ctx.lineTo(4.4, 4.9);
    ctx.moveTo(1.4, -1.0);
    ctx.quadraticCurveTo(0.8, 2.4, 0.5, 7.8);
    ctx.stroke();

  } else if (style === 'bandana') {
    // 4. BANDANA BOJOWA KOMANDOSA
    ctx.beginPath();
    ctx.moveTo(4.5, -4.8);
    ctx.quadraticCurveTo(0.0, -4.4, -5.6, -3.6);
    ctx.lineTo(-5.4, -2.0);
    ctx.quadraticCurveTo(0.0, -2.8, 4.6, -3.0);
    ctx.closePath();
    ctx.fillStyle = headFill;
    ctx.fill();
    ctx.fillStyle = hgCel;
    ctx.fillRect(-5.4, -3.6, 5.2, 1.5);
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.strokeStyle = hgRim;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(4.3, -4.45);
    ctx.quadraticCurveTo(0.2, -4.1, -4.8, -3.35);
    ctx.stroke();

    const ribbonBotChain = updateAndBuildHairChain(
      p, 'bandana_bot', currentFacingDir, torsoTilt, headPitch,
      -5.4, -2.2, 2.70,
      {
        id: 'bd_ribbon_bot',
        phase: 1.6,
        restOffset: -0.06,
        archRoot: 0.22,
        liftMult: 1.45,
        gravMult: 0.85,
        stiffMult: 0.88,
        restProfile: [2.32, 2.04, 1.80, 1.65, 1.70, 1.78]
      }
    );
    drawRibbonBluntStrand(
      ctx,
      ribbonBotChain.pts,
      ribbonBotChain.norms,
      [1.25, 1.55, 1.50, 1.45, 1.40, 1.35, 1.30],
      pal.dark,
      hgOutline,
      null
    );

    const ribbonTopChain = updateAndBuildHairChain(
      p, 'bandana_top', currentFacingDir, torsoTilt, headPitch,
      -5.6, -2.5, 3.15,
      {
        id: 'bd_ribbon_top',
        phase: 0.0,
        restOffset: 0.14,
        archRoot: 0.34,
        liftMult: 1.55,
        gravMult: 0.78,
        stiffMult: 0.84,
        restProfile: [2.54, 2.20, 1.90, 1.70, 1.74, 1.84]
      }
    );
    drawRibbonBluntStrand(
      ctx,
      ribbonTopChain.pts,
      ribbonTopChain.norms,
      [1.35, 1.70, 1.65, 1.60, 1.55, 1.50, 1.45],
      headFill,
      hgOutline,
      pal.highlight
    );

    ctx.fillStyle = pal.dark;
    ctx.beginPath();
    ctx.ellipse(-5.6, -2.5, 1.30, 1.60, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.fillStyle = pal.base;
    ctx.beginPath();
    ctx.ellipse(-5.8, -2.4, 0.80, 1.10, 0.35, 0, Math.PI * 2);
    ctx.fill();

  } else if (style === 'marcus_bandana') {
    // 5. CHUSTA BOJOWA GEARS / MARCUS FENIX (ZERO gradientow)
    ctx.beginPath();
    ctx.moveTo(4.6, -3.5);
    ctx.lineTo(4.4, -5.2);
    ctx.quadraticCurveTo(3.2, -7.7, -1.2, -7.9);
    ctx.quadraticCurveTo(-5.8, -7.8, -6.3, -2.8);
    ctx.quadraticCurveTo(-6.2, -1.6, -5.5, -1.1);
    ctx.quadraticCurveTo(-2.8, -2.9, 0.5, -3.4);
    ctx.quadraticCurveTo(2.8, -3.6, 4.6, -3.5);
    ctx.closePath();
    ctx.fillStyle = headFill;
    ctx.fill();
    ctx.fillStyle = hgCel;
    ctx.beginPath();
    ctx.moveTo(-1.2, -7.9);
    ctx.quadraticCurveTo(-5.8, -7.8, -6.3, -2.8);
    ctx.quadraticCurveTo(-6.2, -1.6, -5.5, -1.1);
    ctx.lineTo(-1.4, -3.0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(4.6, -3.5);
    ctx.lineTo(4.4, -5.2);
    ctx.quadraticCurveTo(3.2, -7.7, -1.2, -7.9);
    ctx.quadraticCurveTo(-5.8, -7.8, -6.3, -2.8);
    ctx.quadraticCurveTo(-6.2, -1.6, -5.5, -1.1);
    ctx.quadraticCurveTo(-2.8, -2.9, 0.5, -3.4);
    ctx.quadraticCurveTo(2.8, -3.6, 4.6, -3.5);
    ctx.closePath();
    ctx.stroke();

    // Wzmocniony otok czolowy
    ctx.beginPath();
    ctx.moveTo(4.6, -3.5);
    ctx.lineTo(4.4, -5.2);
    ctx.quadraticCurveTo(0.6, -5.0, -6.0, -2.6);
    ctx.lineTo(-5.5, -1.1);
    ctx.quadraticCurveTo(-2.8, -2.9, 0.5, -3.4);
    ctx.quadraticCurveTo(2.8, -3.6, 4.6, -3.5);
    ctx.closePath();
    ctx.fillStyle = pal.dark;
    ctx.fill();
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Przeszycia i rim light
    ctx.strokeStyle = hgRim;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(4.4, -4.6);
    ctx.quadraticCurveTo(0.6, -4.4, -5.6, -2.2);
    ctx.moveTo(2.8, -6.8);
    ctx.quadraticCurveTo(-0.8, -7.5, -4.2, -6.5);
    ctx.stroke();

    ctx.strokeStyle = hgSeam;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(3.6, -6.0);
    ctx.quadraticCurveTo(-1.0, -7.5, -5.6, -4.2);
    ctx.moveTo(2.0, -5.0);
    ctx.quadraticCurveTo(-1.6, -6.4, -5.8, -3.0);
    ctx.stroke();

    const marcusBotChain = updateAndBuildHairChain(
      p, 'marcus_bot', currentFacingDir, torsoTilt, headPitch,
      -5.6, -1.4, 2.05,
      {
        id: 'mf_tail_bot',
        phase: 1.2,
        restOffset: -0.04,
        archRoot: 0.18,
        liftMult: 1.30,
        gravMult: 0.90,
        stiffMult: 0.92,
        restProfile: [2.20, 1.95, 1.70, 1.55, 1.50, 1.45]
      }
    );
    drawRibbonBluntStrand(
      ctx,
      marcusBotChain.pts,
      marcusBotChain.norms,
      [1.30, 1.55, 1.45, 1.35, 1.25, 1.15, 1.05],
      pal.dark,
      hgOutline,
      null
    );

    const marcusTopChain = updateAndBuildHairChain(
      p, 'marcus_top', currentFacingDir, torsoTilt, headPitch,
      -5.7, -1.6, 2.35,
      {
        id: 'mf_tail_top',
        phase: 0.2,
        restOffset: 0.10,
        archRoot: 0.26,
        liftMult: 1.38,
        gravMult: 0.82,
        stiffMult: 0.88,
        restProfile: [2.35, 2.05, 1.75, 1.55, 1.55, 1.50]
      }
    );
    drawRibbonBluntStrand(
      ctx,
      marcusTopChain.pts,
      marcusTopChain.norms,
      [1.40, 1.70, 1.60, 1.50, 1.40, 1.30, 1.20],
      headFill,
      hgOutline,
      pal.highlight
    );

    ctx.fillStyle = pal.dark;
    ctx.beginPath();
    ctx.ellipse(-5.6, -1.4, 1.25, 1.55, 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.2;
    ctx.stroke();

  } else if (style === 'boonie') {
    // 6. WOJSKOWY KAPELUSZ POLOWY (Boonie Hat)
    const traceBoonieCrown = () => {
      ctx.beginPath();
      ctx.moveTo(-5.4, -4.4);
      ctx.lineTo(-4.8, -9.4);
      ctx.quadraticCurveTo(-0.5, -10.0, 3.0, -9.2);
      ctx.lineTo(4.2, -4.6);
      ctx.quadraticCurveTo(0.0, -5.0, -5.4, -4.4);
      ctx.closePath();
    };
    traceBoonieCrown();
    ctx.fillStyle = headFill;
    ctx.fill();
    ctx.fillStyle = hgCel;
    ctx.fillRect(-5.1, -9.4, 4.3, 4.8);
    ctx.strokeStyle = hgRim;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(-1.0, -9.4);
    ctx.lineTo(2.7, -8.8);
    ctx.lineTo(3.6, -5.2);
    ctx.stroke();
    traceBoonieCrown();
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.55;
    ctx.stroke();

    ctx.fillStyle = pal.deep;
    ctx.beginPath();
    ctx.moveTo(-5.3, -5.4);
    ctx.lineTo(-5.0, -6.8);
    ctx.quadraticCurveTo(-0.5, -7.4, 3.5, -6.8);
    ctx.lineTo(3.8, -5.4);
    ctx.quadraticCurveTo(-0.5, -6.0, -5.3, -5.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = hgSeam;
    ctx.lineWidth = 0.75;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(-3.2, -5.6); ctx.lineTo(-3.1, -6.9);
    ctx.moveTo(-0.8, -5.8); ctx.lineTo(-0.8, -7.2);
    ctx.moveTo(1.4, -5.6);  ctx.lineTo(1.5, -7.0);
    ctx.stroke();

    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.arc(-2.0, -8.0, 0.45, 0, Math.PI * 2);
    ctx.arc(1.0, -8.0, 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Cien rzucany przez rondo na czolo i skron
    ctx.fillStyle = 'rgba(5, 8, 14, 0.30)';
    ctx.beginPath();
    ctx.moveTo(-5.2, -3.6);
    ctx.quadraticCurveTo(0.0, -4.0, 4.0, -3.8);
    ctx.lineTo(3.6, -2.35);
    ctx.quadraticCurveTo(0.0, -2.55, -4.6, -2.35);
    ctx.closePath();
    ctx.fill();

    // Rondo kapelusza
    ctx.beginPath();
    ctx.moveTo(-8.6, -2.8);
    ctx.quadraticCurveTo(-6.0, -4.6, -5.4, -4.4);
    ctx.quadraticCurveTo(0.0, -5.0, 4.2, -4.6);
    ctx.quadraticCurveTo(6.8, -4.2, 9.6, -2.8);
    ctx.quadraticCurveTo(6.6, -3.6, 4.0, -3.8);
    ctx.quadraticCurveTo(0.0, -4.0, -5.2, -3.6);
    ctx.quadraticCurveTo(-7.0, -3.4, -8.6, -2.8);
    ctx.closePath();
    ctx.fillStyle = pal.dark;
    ctx.fill();
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.strokeStyle = '#181e26';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-2.4, -3.2);
    ctx.quadraticCurveTo(-0.6, 0.8, 0.2, 4.4);
    ctx.stroke();

  } else if (style === 'goggles') {
    // 7. GOGLE BALISTYCZNE NA CZOLE (z wyraznym podwojnym ukosnym blikiem)
    ctx.beginPath();
    ctx.moveTo(4.2, -5.2);
    ctx.quadraticCurveTo(0.0, -5.8, -5.4, -4.6);
    ctx.lineTo(-5.2, -3.6);
    ctx.quadraticCurveTo(0.0, -4.8, 4.0, -4.2);
    ctx.closePath();
    ctx.fillStyle = '#181e26';
    ctx.fill();
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(1.3, -7.1, 4.2, 2.75, 0.8);
    else ctx.rect(1.3, -7.1, 4.2, 2.75);
    ctx.fillStyle = pal.dark;
    ctx.fill();
    ctx.strokeStyle = hgOutline;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#0b1320';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(1.75, -6.65, 3.3, 1.85, 0.5);
    else ctx.rect(1.75, -6.65, 3.3, 1.85);
    ctx.fill();

    // Czysty podwojny ukosny blik na szklach gogli
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(2.1, -6.45);
    ctx.lineTo(3.6, -4.95);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(3.25, -6.45);
    ctx.lineTo(4.55, -5.15);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.fillRect(1.0, -6.45, 0.65, 1.45);
  }

  ctx.restore();
}

/**
 * Renderuje samą głowę z wybranym nakryciem głowy, fryzurą, zarostem i kolorami
 * na kafelku wyboru w Kreatorze Postaci (zakładka "NAKRYCIE GŁOWY").
 */
export function drawHeadHeadgearPreview(
  ctx,
  canvasW,
  canvasH,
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
  // Wyśrodkowanie głowy
  ctx.translate(canvasW * 0.58, canvasH * 0.50);
  const scale = Math.min(canvasW, canvasH) / 29.0;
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

  // 3. Ucho (ukrywane pod kominiarką)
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

  // 4. Zarost twarzy (pod włosami i nakryciem)
  drawCharacterFacialHairProfile(ctx, v, false);

  // 5. Fryzura postaci (włosy z głowy)
  drawCharacterHairProfile(ctx, tileDummy, v, 1, 0, 0, false);
  drawCharacterHairOverEarProfile(ctx, v, hairPal, false);

  // 6. Nakrycie głowy (rysowane na fryzurze)
  drawCharacterHeadgearProfile(ctx, tileDummy, v, false, 1, 0, 0);

  // 7. Oko i brew (dla kominiarki i innych stylów widoczne w otworze)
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

  ctx.restore();
}
