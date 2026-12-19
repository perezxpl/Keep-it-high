// =========================================================================
// UI/RANKBADGES.JS - SYSTEM ODZNAK STOPNI WOJSKOWYCH (INLINE SVG + CANVAS)
// Renderuje 12 odznak rang Modern Military jako niezalezne inline <svg>
// (zero zaleznosci od CSS background-image/spritesheet, zero kolizji ID defs)
// oraz zachowuje obsluge Canvas przez assets/ranks_spritesheet.svg + fallback.
// =========================================================================

export const SPRITE_SHEET_COLS = 4;
export const SPRITE_SHEET_ROWS = 3;
export const SPRITE_CELL_SIZE = 128;

export const RANK_BADGE_MAP = {
  SZEREGOWY: { col: 0, row: 0, bgX: '0%', bgY: '0%' },
  ST_SZEREGOWY: { col: 1, row: 0, bgX: '33.3333%', bgY: '0%' },
  KAPRAL: { col: 2, row: 0, bgX: '66.6667%', bgY: '0%' },
  ST_KAPRAL: { col: 3, row: 0, bgX: '100%', bgY: '0%' },
  PLUTONOWY: { col: 0, row: 1, bgX: '0%', bgY: '50%' },
  SIERZANT: { col: 1, row: 1, bgX: '33.3333%', bgY: '50%' },
  CHORAZY: { col: 2, row: 1, bgX: '66.6667%', bgY: '50%' },
  PODPORUCZNIK: { col: 3, row: 1, bgX: '100%', bgY: '50%' },
  KAPITAN: { col: 0, row: 2, bgX: '0%', bgY: '100%' },
  MAJOR: { col: 1, row: 2, bgX: '33.3333%', bgY: '100%' },
  PULKOWNIK: { col: 2, row: 2, bgX: '66.6667%', bgY: '100%' },
  GENERAL: { col: 3, row: 2, bgX: '100%', bgY: '100%' }
};

let _rankSpritesheetImg = null;
let _isLoaded = false;

function normalizeRankId(rankId) {
  const normId = String(rankId || 'SZEREGOWY').toUpperCase();
  return RANK_BADGE_MAP[normId] ? normId : 'SZEREGOWY';
}

// =========================================================================
// WEKTOROWE KSZTALTY INLINE SVG (viewBox 0 0 128 128, brak <defs>/rgba/filter)
// Wysoki kontrast pod ciemny grafit #0D1014 (Industrial Hazard 85/10/5)
// =========================================================================

function svgShield(borderColor, innerStroke = '#e2e8f0', innerOpacity = '0.22', borderWidth = 4) {
  return (
    `<path d="M26 10 H102 Q112 10 112 20 V86 L64 118 L16 86 V20 Q16 10 26 10 Z" ` +
    `fill="#161c26" stroke="${borderColor}" stroke-width="${borderWidth}" stroke-linejoin="round"/>` +
    `<path d="M31 16 H97 Q105 16 105 24 V83 L64 110 L23 83 V24 Q23 16 31 16 Z" ` +
    `fill="#0d1219" stroke="${innerStroke}" stroke-opacity="${innerOpacity}" stroke-width="1.6"/>`
  );
}

function svgBar(cx, y, w, h, hiColor, loColor) {
  const hw = w / 2;
  const mh = y + h / 2;
  return (
    `<polygon points="${cx - hw},${y} ${cx + hw},${y} ${cx + hw - 4},${mh} ${cx - hw + 4},${mh}" fill="${hiColor}"/>` +
    `<polygon points="${cx - hw + 4},${mh} ${cx + hw - 4},${mh} ${cx + hw},${y + h} ${cx - hw},${y + h}" fill="${loColor}"/>` +
    `<polygon points="${cx - hw},${y} ${cx + hw},${y} ${cx + hw},${y + h} ${cx - hw},${y + h}" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1.2"/>` +
    `<circle cx="${cx}" cy="${mh}" r="2.2" fill="#ffffff"/>`
  );
}

function svgChevron(cx, cy, w, thick, rise, hiColor, loColor) {
  const hw = w / 2;
  return (
    `<path d="M${cx - hw} ${cy + rise} L${cx} ${cy} L${cx} ${cy + thick} L${cx - hw} ${cy + rise + thick} Z" fill="${hiColor}" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1"/>` +
    `<path d="M${cx} ${cy} L${cx + hw} ${cy + rise} L${cx + hw} ${cy + rise + thick} L${cx} ${cy + thick} Z" fill="${loColor}" stroke="#ffffff" stroke-opacity="0.3" stroke-width="1"/>` +
    `<line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy + thick}" stroke="#ffffff" stroke-width="1.6" stroke-opacity="0.85"/>`
  );
}

function svgRocker(cx, cy, w, thick, hiColor, loColor) {
  const hw = w / 2;
  return (
    `<path d="M${cx - hw} ${cy} Q${cx} ${cy + 10} ${cx + hw} ${cy} L${cx + hw} ${cy + thick} Q${cx} ${cy + 10 + thick} ${cx - hw} ${cy + thick} Z" fill="${hiColor}" stroke="${loColor}" stroke-width="1.2"/>` +
    `<path d="M${cx - hw + 2} ${cy + thick * 0.55} Q${cx} ${cy + 10 + thick * 0.55} ${cx + hw - 2} ${cy + thick * 0.55}" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1"/>` +
    `<circle cx="${cx - hw + 9}" cy="${cy + thick * 0.5}" r="2" fill="#ffffff"/>` +
    `<circle cx="${cx + hw - 9}" cy="${cy + thick * 0.5}" r="2" fill="#ffffff"/>`
  );
}

function svgStar(cx, cy, rOut, rIn, hiColor, loColor) {
  let parts = '';
  for (let i = 0; i < 5; i++) {
    const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const a1 = a0 + Math.PI / 5;
    const aPrev = a0 - Math.PI / 5;
    const xTip = (cx + Math.cos(a0) * rOut).toFixed(1);
    const yTip = (cy + Math.sin(a0) * rOut).toFixed(1);
    const xIn1 = (cx + Math.cos(a1) * rIn).toFixed(1);
    const yIn1 = (cy + Math.sin(a1) * rIn).toFixed(1);
    const xIn0 = (cx + Math.cos(aPrev) * rIn).toFixed(1);
    const yIn0 = (cy + Math.sin(aPrev) * rIn).toFixed(1);
    parts += `<polygon points="${cx},${cy} ${xTip},${yTip} ${xIn1},${yIn1}" fill="${hiColor}"/>`;
    parts += `<polygon points="${cx},${cy} ${xIn0},${yIn0} ${xTip},${yTip}" fill="${loColor}"/>`;
  }
  return parts + `<circle cx="${cx}" cy="${cy}" r="2.2" fill="#ffffff"/>`;
}

function svgDiamond(cx, cy, w, h, hiColor, midColor, loColor) {
  const hw = w / 2;
  const hh = h / 2;
  return (
    `<polygon points="${cx},${cy - hh - 4} ${cx + hw + 4},${cy} ${cx},${cy + hh + 4} ${cx - hw - 4},${cy}" fill="none" stroke="${hiColor}" stroke-width="2.4"/>` +
    `<polygon points="${cx},${cy} ${cx},${cy - hh} ${cx - hw},${cy}" fill="${hiColor}"/>` +
    `<polygon points="${cx},${cy} ${cx + hw},${cy} ${cx},${cy - hh}" fill="${midColor}"/>` +
    `<polygon points="${cx},${cy} ${cx - hw},${cy} ${cx},${cy + hh}" fill="${midColor}"/>` +
    `<polygon points="${cx},${cy} ${cx},${cy + hh} ${cx + hw},${cy}" fill="${loColor}"/>` +
    `<circle cx="${cx}" cy="${cy}" r="4" fill="#38bdf8" stroke="#ffffff" stroke-width="1"/>`
  );
}

function svgWreath(cx, cy, r, color) {
  return (
    `<path d="M${cx - 6} ${cy + r} C${cx - r - 10} ${cy + r * 0.48}, ${cx - r - 10} ${cy - r * 0.48}, ${cx - 7} ${cy - r}" fill="none" stroke="${color}" stroke-width="3.6" stroke-linecap="round"/>` +
    `<path d="M${cx + 6} ${cy + r} C${cx + r + 10} ${cy + r * 0.48}, ${cx + r + 10} ${cy - r * 0.48}, ${cx + 7} ${cy - r}" fill="none" stroke="${color}" stroke-width="3.6" stroke-linecap="round"/>` +
    `<ellipse cx="${cx - r + 2}" cy="${cy - 12}" rx="6.5" ry="3.2" transform="rotate(-35 ${cx - r + 2} ${cy - 12})" fill="${color}"/>` +
    `<ellipse cx="${cx - r - 2}" cy="${cy}" rx="6.8" ry="3.2" transform="rotate(5 ${cx - r - 2} ${cy})" fill="${color}"/>` +
    `<ellipse cx="${cx - r + 4}" cy="${cy + 12}" rx="6.5" ry="3.2" transform="rotate(40 ${cx - r + 4} ${cy + 12})" fill="${color}"/>` +
    `<ellipse cx="${cx + r - 2}" cy="${cy - 12}" rx="6.5" ry="3.2" transform="rotate(35 ${cx + r - 2} ${cy - 12})" fill="${color}"/>` +
    `<ellipse cx="${cx + r + 2}" cy="${cy}" rx="6.8" ry="3.2" transform="rotate(-5 ${cx + r + 2} ${cy})" fill="${color}"/>` +
    `<ellipse cx="${cx + r - 4}" cy="${cy + 12}" rx="6.5" ry="3.2" transform="rotate(-40 ${cx + r - 4} ${cy + 12})" fill="${color}"/>` +
    `<rect x="${cx - 9}" y="${cy + r - 3}" width="18" height="6" rx="2" fill="#fef08a"/>`
  );
}

function svgEagle(cx, cy) {
  return (
    `<path d="M${cx} ${cy - 2} C${cx - 16} ${cy - 15}, ${cx - 28} ${cy - 9}, ${cx - 33} ${cy + 4} C${cx - 24} ${cy + 3}, ${cx - 14} ${cy + 8}, ${cx} ${cy + 12} Z" fill="#facc15"/>` +
    `<path d="M${cx} ${cy - 2} C${cx + 16} ${cy - 15}, ${cx + 28} ${cy - 9}, ${cx + 33} ${cy + 4} C${cx + 24} ${cy + 3}, ${cx + 14} ${cy + 8}, ${cx} ${cy + 12} Z" fill="#eab308"/>` +
    `<path d="M${cx - 33} ${cy + 4} L${cx - 26} ${cy + 8} L${cx - 19} ${cy + 7} L${cx - 13} ${cy + 10} L${cx} ${cy + 13} L${cx + 13} ${cy + 10} L${cx + 19} ${cy + 7} L${cx + 26} ${cy + 8} L${cx + 33} ${cy + 4}" stroke="#fef08a" stroke-width="1.3" fill="none"/>` +
    `<path d="M${cx} ${cy - 11} L${cx + 4} ${cy - 6} L${cx + 5} ${cy + 7} L${cx} ${cy + 15} L${cx - 5} ${cy + 7} L${cx - 4} ${cy - 6} Z" fill="#fef08a"/>` +
    `<polygon points="${cx - 5},${cy - 11} ${cx - 6},${cy - 16} ${cx - 2},${cy - 13} ${cx},${cy - 17} ${cx + 2},${cy - 13} ${cx + 6},${cy - 16} ${cx + 5},${cy - 11}" fill="#ffffff"/>`
  );
}

function buildRankSvgInner(normId) {
  switch (normId) {
    case 'SZEREGOWY':
      return svgShield('#38bdf8', '#7dd3fc', '0.32') + svgBar(64, 54, 62, 16, '#e0f2fe', '#0284c7');
    case 'ST_SZEREGOWY':
      return (
        svgShield('#38bdf8', '#7dd3fc', '0.32') +
        svgBar(64, 42, 62, 13, '#e0f2fe', '#0284c7') +
        svgBar(64, 64, 62, 13, '#e0f2fe', '#0284c7')
      );
    case 'KAPRAL':
      return (
        svgShield('#f59e0b', '#fcd34d', '0.32') +
        svgChevron(64, 34, 66, 12, 17, '#fef08a', '#ca8a04') +
        svgChevron(64, 54, 66, 12, 17, '#fef08a', '#ca8a04')
      );
    case 'ST_KAPRAL':
      return (
        svgShield('#f59e0b', '#fcd34d', '0.32') +
        svgChevron(64, 28, 66, 11, 16, '#fef08a', '#ca8a04') +
        svgChevron(64, 45, 66, 11, 16, '#fef08a', '#ca8a04') +
        svgRocker(64, 72, 62, 10, '#facc15', '#a16207')
      );
    case 'PLUTONOWY':
      return (
        svgShield('#f59e0b', '#fcd34d', '0.32') +
        svgChevron(64, 26, 66, 11, 16, '#fef08a', '#ca8a04') +
        svgChevron(64, 43, 66, 11, 16, '#fef08a', '#ca8a04') +
        svgChevron(64, 60, 66, 11, 16, '#fef08a', '#ca8a04')
      );
    case 'SIERZANT':
      return (
        svgShield('#f59e0b', '#fcd34d', '0.32') +
        svgChevron(64, 22, 66, 10, 15, '#fef08a', '#ca8a04') +
        svgChevron(64, 37, 66, 10, 15, '#fef08a', '#ca8a04') +
        svgChevron(64, 52, 66, 10, 15, '#fef08a', '#ca8a04') +
        svgRocker(64, 76, 62, 10, '#facc15', '#a16207')
      );
    case 'CHORAZY':
      return svgShield('#cbd5e1', '#7dd3fc', '0.36') + svgDiamond(64, 60, 44, 54, '#ffffff', '#94a3b8', '#475569');
    case 'PODPORUCZNIK':
      return (
        svgShield('#cbd5e1', '#7dd3fc', '0.36') +
        svgStar(64, 42, 16, 6.8, '#ffffff', '#94a3b8') +
        svgStar(64, 76, 16, 6.8, '#ffffff', '#94a3b8')
      );
    case 'KAPITAN':
      return (
        svgShield('#cbd5e1', '#7dd3fc', '0.36') +
        svgStar(64, 38, 14, 6, '#ffffff', '#94a3b8') +
        svgStar(44, 72, 14, 6, '#ffffff', '#94a3b8') +
        svgStar(84, 72, 14, 6, '#ffffff', '#94a3b8')
      );
    case 'MAJOR':
      return (
        svgShield('#fbbf24', '#fef08a', '0.4') +
        svgWreath(64, 60, 27, '#facc15') +
        svgStar(64, 59, 15, 6.2, '#fef08a', '#ca8a04')
      );
    case 'PULKOWNIK':
      return (
        svgShield('#fbbf24', '#fef08a', '0.4') +
        svgEagle(64, 42) +
        svgStar(64, 67, 10, 4.2, '#ffffff', '#94a3b8') +
        svgBar(64, 80, 52, 8, '#fef08a', '#a16207') +
        svgBar(64, 91, 52, 8, '#fef08a', '#a16207')
      );
    case 'GENERAL':
      return (
        svgShield('#ef4444', '#facc15', '0.62', 4.6) +
        `<line x1="38" y1="84" x2="90" y2="34" stroke="#e2e8f0" stroke-width="3.4" stroke-linecap="round"/>` +
        `<line x1="90" y1="84" x2="38" y2="34" stroke="#e2e8f0" stroke-width="3.4" stroke-linecap="round"/>` +
        `<circle cx="38" cy="84" r="4" fill="#facc15"/>` +
        `<circle cx="90" cy="84" r="4" fill="#facc15"/>` +
        svgWreath(64, 61, 30, '#facc15') +
        svgEagle(64, 46) +
        svgStar(64, 76, 9, 3.8, '#fef08a', '#ca8a04') +
        svgStar(46, 84, 7.5, 3.1, '#fef08a', '#ca8a04') +
        svgStar(82, 84, 7.5, 3.1, '#fef08a', '#ca8a04')
      );
    default:
      return svgShield('#38bdf8', '#7dd3fc', '0.32') + svgBar(64, 54, 62, 16, '#e0f2fe', '#0284c7');
  }
}

/**
 * Zwraca czyste, samodzielne inline <svg viewBox="0 0 128 128"> dla danej rangi.
 */
export function getRankBadgeSvg(rankId, extraClass = '') {
  const normId = normalizeRankId(rankId);
  const cls = `rank-badge-svg${extraClass ? ` ${extraClass}` : ''}`;
  return `<svg class="${cls}" viewBox="0 0 128 128" width="100%" height="100%" focusable="false" aria-hidden="true">${buildRankSvgInner(normId)}</svg>`;
}

/**
 * Inicjalizuje i wczytuje obraz sprite sheetu rang do pamięci podręcznej Canvas
 */
export function initRankBadges() {
  if (typeof Image === 'undefined') return;
  if (!_rankSpritesheetImg) {
    _rankSpritesheetImg = new Image();
    _rankSpritesheetImg.onload = () => {
      _isLoaded = true;
    };
    _rankSpritesheetImg.onerror = (err) => {
      console.warn('[RANK BADGES] Nie udalo sie zaladowac sprite sheetu:', err);
    };
    _rankSpritesheetImg.src = './assets/ranks_spritesheet.svg?v=v9s_inline_svg_badges';
  }
}

/**
 * Zwraca instancję obrazu sprite sheetu
 */
export function getRankSpritesheetImage() {
  if (!_rankSpritesheetImg) {
    initRankBadges();
  }
  return _rankSpritesheetImg;
}

/**
 * Zwraca współrzędne w sprite sheecie dla danego identyfikatora rangi
 */
export function getRankBadgeCoords(rankId) {
  const normId = normalizeRankId(rankId);
  const cfg = RANK_BADGE_MAP[normId];
  return {
    col: cfg.col,
    row: cfg.row,
    sx: cfg.col * SPRITE_CELL_SIZE,
    sy: cfg.row * SPRITE_CELL_SIZE,
    sw: SPRITE_CELL_SIZE,
    sh: SPRITE_CELL_SIZE,
    bgX: cfg.bgX,
    bgY: cfg.bgY
  };
}

/**
 * Rysuje profesjonalną odznakę stopnia na kontekście HTML5 Canvas
 * z czytelnym fallbackiem proceduralnym zanim załaduje się arkusz SVG.
 */
export function drawRankBadge(ctx, rankId, dx, dy, dw = 32, dh = 32) {
  if (!ctx) return;
  const normId = normalizeRankId(rankId);
  const img = getRankSpritesheetImage();
  const coords = getRankBadgeCoords(normId);

  if ((_isLoaded || (img && img.complete)) && img && (img.naturalWidth > 0 || img.width > 0)) {
    ctx.drawImage(
      img,
      coords.sx, coords.sy, coords.sw, coords.sh,
      dx, dy, dw, dh
    );
    return;
  }

  // Fallback proceduralny dopasowany kolorystycznie do tieru
  const tierColor = (normId === 'GENERAL')
    ? '#ef4444'
    : (normId === 'MAJOR' || normId === 'PULKOWNIK' || normId === 'KAPRAL' || normId === 'ST_KAPRAL' || normId === 'PLUTONOWY' || normId === 'SIERZANT')
      ? '#f59e0b'
      : (normId === 'CHORAZY' || normId === 'PODPORUCZNIK' || normId === 'KAPITAN')
        ? '#cbd5e1'
        : '#38bdf8';

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(dx + dw * 0.2, dy + dh * 0.08);
  ctx.lineTo(dx + dw * 0.8, dy + dh * 0.08);
  ctx.lineTo(dx + dw * 0.88, dy + dh * 0.16);
  ctx.lineTo(dx + dw * 0.88, dy + dh * 0.68);
  ctx.lineTo(dx + dw * 0.5, dy + dh * 0.92);
  ctx.lineTo(dx + dw * 0.12, dy + dh * 0.68);
  ctx.lineTo(dx + dw * 0.12, dy + dh * 0.16);
  ctx.closePath();
  ctx.fillStyle = '#161c26';
  ctx.fill();
  ctx.strokeStyle = tierColor;
  ctx.lineWidth = Math.max(1, dw * 0.06);
  ctx.stroke();

  // Prosty symbol centralny gwarantujący czytelność nawet na 13px
  ctx.fillStyle = tierColor;
  ctx.fillRect(dx + dw * 0.28, dy + dh * 0.44, dw * 0.44, Math.max(1.5, dh * 0.12));
  ctx.restore();
}

/**
 * Aktualizuje element DOM, wstrzykujac niezalezne inline <svg viewBox="0 0 128 128">.
 */
export function applyRankBadgeToElement(element, rankId) {
  if (!element) return;
  const normId = normalizeRankId(rankId);

  element.classList.add('rank-badge-sprite');
  Array.from(element.classList).forEach((c) => {
    if (c.startsWith('rank-sprite-')) {
      element.classList.remove(c);
    }
  });
  element.classList.add(`rank-sprite-${normId}`);
  if (element.style) {
    element.style.backgroundImage = 'none';
    element.style.backgroundPosition = '';
  }

  const alreadySynced = element.dataset?.rankBadgeId === normId
    && typeof element.querySelector === 'function'
    && !!element.querySelector('svg.rank-badge-svg');
  if (!alreadySynced) {
    element.innerHTML = getRankBadgeSvg(normId);
    if (element.dataset) element.dataset.rankBadgeId = normId;
  }
}

/**
 * Tworzy gotowy element HTML z inline <svg> odznaki danej rangi
 */
export function createRankBadgeElement(rankId, extraClass = '') {
  if (typeof document === 'undefined') return null;
  const div = document.createElement('div');
  if (extraClass) {
    div.className = extraClass.trim();
  }
  applyRankBadgeToElement(div, rankId);
  return div;
}

// Automatyczna inicjalizacja przy imporcie w przeglądarce
if (typeof window !== 'undefined') {
  initRankBadges();
}
