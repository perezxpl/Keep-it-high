// =============================================================================
// WEAPONS/FLAMETHROWER/STATE.JS - Stałe, spritesheet, żywe pule i helpery
// =============================================================================

import { clearFireVisualPools } from '../../hazards/fireVisuals.js';

export const FLAME_SPRITESHEET_URL = './assets/weapons/flame_spritesheet.svg?v=v489_liquid_napalm_continuous_stream';
export const FLAME_CELL_SIZE = 128;
export const FLAME_COLS = 8;
export const FLAME_ROW_STREAM = 0;
export const FLAME_ROW_SURFACE = 1;
export const FLAME_ROW_PILOT = 2;

let _flameSpritesheetImg = null;
let _isSpritesheetLoaded = false;

/**
 * Inicjalizacja i asynchroniczne ładowanie arkusza sprite'ów ognia
 */
export function initFlameSpritesheet() {
  if (_flameSpritesheetImg) return _flameSpritesheetImg;
  if (typeof Image === 'undefined') return null;

  _flameSpritesheetImg = new Image();
  _flameSpritesheetImg.src = FLAME_SPRITESHEET_URL;
  _flameSpritesheetImg.onload = () => {
    _isSpritesheetLoaded = true;
  };
  return _flameSpritesheetImg;
}

if (typeof window !== 'undefined') {
  initFlameSpritesheet();
}

export function getFlameSpritesheet() {
  if (!_flameSpritesheetImg) return initFlameSpritesheet();
  return _flameSpritesheetImg;
}

// Współdzielone, żywe tablice cząstek (zachowują stałą referencję między modułami)
export const activeFlameStreams = [];
export const activeSurfaceFires = [];
export const activeImpactSplashes = [];
export const activeFuelGlobs = [];

/**
 * Test przecięcia promienia z prostokątem AABB
 */
export function getSegmentAABBHitT(x1, y1, x2, y2, left, top, right, bottom) {
  let tMin = 0;
  let tMax = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;

  if (Math.abs(dx) > 1e-6) {
    let tx1 = (left - x1) / dx;
    let tx2 = (right - x1) / dx;
    if (tx1 > tx2) { const tmp = tx1; tx1 = tx2; tx2 = tmp; }
    tMin = Math.max(tMin, tx1);
    tMax = Math.min(tMax, tx2);
    if (tMin > tMax) return null;
  } else if (x1 < left || x1 > right) {
    return null;
  }

  if (Math.abs(dy) > 1e-6) {
    let ty1 = (top - y1) / dy;
    let ty2 = (bottom - y1) / dy;
    if (ty1 > ty2) { const tmp = ty1; ty1 = ty2; ty2 = tmp; }
    tMin = Math.max(tMin, ty1);
    tMax = Math.min(tMax, ty2);
    if (tMin > tMax) return null;
  } else if (y1 < top || y1 > bottom) {
    return null;
  }

  return (tMin >= 0 && tMin <= 1) ? tMin : null;
}

/**
 * Reset stanu miotacza ognia (np. zmiana areny, reset rundy)
 */
export function clearFlamethrowerState() {
  activeFlameStreams.length = 0;
  activeFuelGlobs.length = 0;
  activeSurfaceFires.length = 0;
  activeImpactSplashes.length = 0;
  clearFireVisualPools();
}

/**
 * Sprawdza, czy wskazany prostokąt koliduje z aktywnym ogniem powierzchniowym, kroplami paliwa lub strumieniem płomieni.
 */
export function hasFireHazardInBox(minX, minY, maxX, maxY) {
  for (let i = 0; i < activeSurfaceFires.length; i++) {
    const f = activeSurfaceFires[i];
    if (!f || f.dead || f.life <= 0) continue;
    const halfW = (f.width || 34) * 0.55 + 22;
    const fLeft = f.x - halfW;
    const fRight = f.x + halfW;
    const fTop = f.y - 40;
    const fBottom = f.y + 18;
    if (maxX >= fLeft && minX <= fRight && maxY >= fTop && minY <= fBottom) {
      return true;
    }
  }

  for (let i = 0; i < activeFuelGlobs.length; i++) {
    const g = activeFuelGlobs[i];
    if (!g || g.dead || g.life <= 0) continue;
    const pad = 34;
    if (maxX >= g.x - pad && minX <= g.x + pad && maxY >= g.y - 36 && minY <= g.y + 120) {
      return true;
    }
  }

  for (let i = 0; i < activeFlameStreams.length; i++) {
    const p = activeFlameStreams[i];
    if (!p || p.dead || p.life <= 0) continue;
    const r = (p.radius || 18) + 26;
    if (maxX >= p.x - r && minX <= p.x + r && maxY >= p.y - r && minY <= p.y + r) {
      return true;
    }
  }

  return false;
}
