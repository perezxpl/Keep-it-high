// =============================================================================
// JS/GAME/CROSSHAIR.JS
// Czysty modul lisciowy celownika: ustawienia (localStorage + cache),
// dynamiczna celnosc FPS (zero-alloc) oraz wspolny renderer 1:1 (mecz + kreator).
// =============================================================================

export const CROSSHAIR_STORAGE_KEY = 'keep_it_high_crosshair_v1';

export const CROSSHAIR_SHAPES = Object.freeze([
  Object.freeze({ id: 'default', label: 'Domyślny' }),
  Object.freeze({ id: 'dot', label: 'Kropka' }),
  Object.freeze({ id: 'x_cross', label: 'Krzyżyk X' })
]);

export const CROSSHAIR_COLORS = Object.freeze([
  Object.freeze({ id: 'cyan', label: 'Cyjan', hex: '#00F5FF' }),
  Object.freeze({ id: 'lime', label: 'Limonka', hex: '#39FF14' }),
  Object.freeze({ id: 'yellow', label: 'Żółty', hex: '#FFE600' }),
  Object.freeze({ id: 'magenta', label: 'Magenta', hex: '#FF2EF5' }),
  Object.freeze({ id: 'white', label: 'Biały', hex: '#FFFFFF' }),
  Object.freeze({ id: 'red', label: 'Czerwony', hex: '#FF3B30' })
]);

export const CROSSHAIR_DEFAULTS = Object.freeze({
  shape: 'default',
  color: '#00F5FF',
  size: 100,
  thickness: 2.0,
  outline: true,
  dynamicSpread: true
});

export const CROSSHAIR_OUTLINE_COLOR = 'rgba(6, 10, 14, 0.9)';
export const CROSSHAIR_RING_OUTLINE_COLOR = 'rgba(6, 10, 14, 0.65)';
export const CROSSHAIR_SIZE_MIN = 70;
export const CROSSHAIR_SIZE_MAX = 160;
export const CROSSHAIR_SIZE_STEP = 10;
export const CROSSHAIR_THICKNESS_MIN = 1.5;
export const CROSSHAIR_THICKNESS_MAX = 3.5;
export const CROSSHAIR_THICKNESS_STEP = 0.5;
export const CROSSHAIR_MAX_SPREAD_PX = 28;

const INV_SQRT2 = 0.7071067811865475;
const TWO_PI = Math.PI * 2;

const _settingsCache = {
  shape: CROSSHAIR_DEFAULTS.shape,
  color: CROSSHAIR_DEFAULTS.color,
  size: CROSSHAIR_DEFAULTS.size,
  thickness: CROSSHAIR_DEFAULTS.thickness,
  outline: CROSSHAIR_DEFAULTS.outline,
  dynamicSpread: CROSSHAIR_DEFAULTS.dynamicSpread
};
let _settingsLoaded = false;

const _spreadState = {
  currentPx: 0,
  bloomPx: 0,
  lastKick: 0,
  lastRise: 0,
  lastCooldown: 0,
  lastWeaponId: '',
  initialized: false
};

function isValidShape(shape) {
  return shape === 'default' || shape === 'dot' || shape === 'x_cross';
}

function normalizeColorHex(color) {
  if (typeof color !== 'string') return CROSSHAIR_DEFAULTS.color;
  const upper = color.trim().toUpperCase();
  for (let i = 0; i < CROSSHAIR_COLORS.length; i++) {
    if (CROSSHAIR_COLORS[i].hex === upper) return upper;
  }
  return CROSSHAIR_DEFAULTS.color;
}

function clampAndSnap(value, min, max, step, fallback) {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  const clamped = num < min ? min : (num > max ? max : num);
  const snapped = Math.round((clamped - min) / step) * step + min;
  const precisionFix = Math.round(snapped * 100) / 100;
  return precisionFix < min ? min : (precisionFix > max ? max : precisionFix);
}

function resolveStorage(explicitStorage) {
  if (explicitStorage !== undefined) return explicitStorage;
  try {
    return (typeof globalThis !== 'undefined' && globalThis.localStorage) ? globalThis.localStorage : null;
  } catch (_) {
    return null;
  }
}

export function sanitizeCrosshairSettings(raw, out = null) {
  const target = out || {
    shape: CROSSHAIR_DEFAULTS.shape,
    color: CROSSHAIR_DEFAULTS.color,
    size: CROSSHAIR_DEFAULTS.size,
    thickness: CROSSHAIR_DEFAULTS.thickness,
    outline: CROSSHAIR_DEFAULTS.outline,
    dynamicSpread: CROSSHAIR_DEFAULTS.dynamicSpread
  };
  const src = (raw && typeof raw === 'object') ? raw : null;

  target.shape = (src && isValidShape(src.shape)) ? src.shape : CROSSHAIR_DEFAULTS.shape;
  target.color = src ? normalizeColorHex(src.color) : CROSSHAIR_DEFAULTS.color;
  target.size = src
    ? clampAndSnap(src.size, CROSSHAIR_SIZE_MIN, CROSSHAIR_SIZE_MAX, CROSSHAIR_SIZE_STEP, CROSSHAIR_DEFAULTS.size)
    : CROSSHAIR_DEFAULTS.size;
  target.thickness = src
    ? clampAndSnap(src.thickness, CROSSHAIR_THICKNESS_MIN, CROSSHAIR_THICKNESS_MAX, CROSSHAIR_THICKNESS_STEP, CROSSHAIR_DEFAULTS.thickness)
    : CROSSHAIR_DEFAULTS.thickness;
  target.outline = (src && typeof src.outline === 'boolean') ? src.outline : CROSSHAIR_DEFAULTS.outline;
  target.dynamicSpread = (src && typeof src.dynamicSpread === 'boolean') ? src.dynamicSpread : CROSSHAIR_DEFAULTS.dynamicSpread;
  return target;
}

export function loadCrosshairSettings(explicitStorage) {
  const storage = resolveStorage(explicitStorage);
  let parsed = null;
  if (storage && typeof storage.getItem === 'function') {
    try {
      const raw = storage.getItem(CROSSHAIR_STORAGE_KEY);
      if (raw) parsed = JSON.parse(raw);
    } catch (_) {
      parsed = null;
    }
  }
  sanitizeCrosshairSettings(parsed, _settingsCache);
  _settingsLoaded = true;
  return _settingsCache;
}

export function getCrosshairSettings() {
  if (!_settingsLoaded) {
    loadCrosshairSettings();
  }
  return _settingsCache;
}

function persistSettings(explicitStorage) {
  const storage = resolveStorage(explicitStorage);
  if (!storage || typeof storage.setItem !== 'function') return;
  try {
    storage.setItem(CROSSHAIR_STORAGE_KEY, JSON.stringify(_settingsCache));
  } catch (_) {}
}

export function saveCrosshairSettings(patch, explicitStorage) {
  if (!_settingsLoaded) {
    loadCrosshairSettings(explicitStorage);
  }
  const src = (patch && typeof patch === 'object') ? patch : null;
  if (src) {
    if (Object.prototype.hasOwnProperty.call(src, 'shape')) {
      _settingsCache.shape = isValidShape(src.shape) ? src.shape : CROSSHAIR_DEFAULTS.shape;
    }
    if (Object.prototype.hasOwnProperty.call(src, 'color')) {
      _settingsCache.color = normalizeColorHex(src.color);
    }
    if (Object.prototype.hasOwnProperty.call(src, 'size')) {
      _settingsCache.size = clampAndSnap(src.size, CROSSHAIR_SIZE_MIN, CROSSHAIR_SIZE_MAX, CROSSHAIR_SIZE_STEP, CROSSHAIR_DEFAULTS.size);
    }
    if (Object.prototype.hasOwnProperty.call(src, 'thickness')) {
      _settingsCache.thickness = clampAndSnap(src.thickness, CROSSHAIR_THICKNESS_MIN, CROSSHAIR_THICKNESS_MAX, CROSSHAIR_THICKNESS_STEP, CROSSHAIR_DEFAULTS.thickness);
    }
    if (Object.prototype.hasOwnProperty.call(src, 'outline')) {
      _settingsCache.outline = (typeof src.outline === 'boolean') ? src.outline : CROSSHAIR_DEFAULTS.outline;
    }
    if (Object.prototype.hasOwnProperty.call(src, 'dynamicSpread')) {
      _settingsCache.dynamicSpread = (typeof src.dynamicSpread === 'boolean') ? src.dynamicSpread : CROSSHAIR_DEFAULTS.dynamicSpread;
    }
  }
  persistSettings(explicitStorage);
  return _settingsCache;
}

export function resetCrosshairSettings(explicitStorage) {
  sanitizeCrosshairSettings(null, _settingsCache);
  _settingsLoaded = true;
  persistSettings(explicitStorage);
  return _settingsCache;
}

export function resetCrosshairDynamicSpread() {
  _spreadState.currentPx = 0;
  _spreadState.bloomPx = 0;
  _spreadState.lastKick = 0;
  _spreadState.lastRise = 0;
  _spreadState.lastCooldown = 0;
  _spreadState.lastWeaponId = '';
  _spreadState.initialized = false;
}

export function getCrosshairDynamicSpreadPx() {
  return _spreadState.currentPx;
}

/**
 * Oblicza docelowy bazowy rozrzut wizualny (px) z parametrow broni i postawy gracza.
 * Zero alokacji. Bez modyfikacji js/weapons.js.
 */
export function computeTargetCrosshairSpread(playerObj, weaponDef) {
  const wep = weaponDef || (playerObj ? playerObj.currentWeapon : null);
  const rawSpread = (wep && typeof wep.spread === 'number' && Number.isFinite(wep.spread))
    ? (wep.spread > 0 ? wep.spread : 0)
    : 0.03;

  // Krzywa pierwiastkowa daje czytelna separacje: SNIPER ~2.5px, AK47 ~6.8px, SHOTGUN ~13.0px
  let basePx = 1.0 + Math.sqrt(rawSpread) * 29.0;
  if (basePx > 17.5) basePx = 17.5;

  if (playerObj) {
    const isCrouched = !!(playerObj.isCrouching || playerObj.isProne);
    if (isCrouched) {
      const cMult = (wep && typeof wep.crouchSpreadMult === 'number' && Number.isFinite(wep.crouchSpreadMult))
        ? wep.crouchSpreadMult
        : 0.6;
      const clampedMult = cMult < 0.35 ? 0.35 : (cMult > 0.85 ? 0.85 : cMult);
      basePx *= clampedMult;
    }

    const vx = (typeof playerObj.vx === 'number' && Number.isFinite(playerObj.vx)) ? Math.abs(playerObj.vx) : 0;
    const isAirborne = (playerObj.onGround === false);
    const isJetpacking = !!playerObj.isJetpacking;

    if (isJetpacking) {
      basePx += 4.2;
    } else if (isAirborne) {
      basePx += 2.6;
    }

    if (vx > 0.6) {
      const moveRatio = vx > 8.0 ? 1.0 : ((vx - 0.6) / 7.4);
      basePx += moveRatio * (isCrouched ? 1.0 : 2.6);
    }
  }

  return basePx < 0 ? 0 : (basePx > 22 ? 22 : basePx);
}

/**
 * Aktualizuje plynny rozrzut dynamiczny celownika (bloom po strzale + wygaszanie + postawa).
 * Zero alokacji. Bezpieczny dla wywolania raz na klatke lub w testach jednostkowych.
 */
export function updateCrosshairDynamicSpread(playerObj, weaponDef, dtFrames = 1) {
  const step = (typeof dtFrames === 'number' && Number.isFinite(dtFrames) && dtFrames > 0)
    ? (dtFrames > 6 ? 6 : dtFrames)
    : 1;

  const wep = weaponDef || (playerObj ? playerObj.currentWeapon : null);
  const weaponId = (wep && wep.id) ? wep.id : '';
  const kick = (playerObj && typeof playerObj.weaponKickback === 'number' && Number.isFinite(playerObj.weaponKickback))
    ? (playerObj.weaponKickback > 0 ? playerObj.weaponKickback : 0)
    : 0;
  const rise = (playerObj && typeof playerObj.muzzleRise === 'number' && Number.isFinite(playerObj.muzzleRise))
    ? (playerObj.muzzleRise > 0 ? playerObj.muzzleRise : 0)
    : 0;
  const cooldown = (playerObj && typeof playerObj.shootCooldown === 'number' && Number.isFinite(playerObj.shootCooldown))
    ? (playerObj.shootCooldown > 0 ? playerObj.shootCooldown : 0)
    : 0;

  const baseTarget = computeTargetCrosshairSpread(playerObj, wep);

  if (!_spreadState.initialized || weaponId !== _spreadState.lastWeaponId) {
    _spreadState.initialized = true;
    _spreadState.lastWeaponId = weaponId;
    _spreadState.bloomPx = 0;
    _spreadState.lastKick = kick;
    _spreadState.lastRise = rise;
    _spreadState.lastCooldown = cooldown;
    _spreadState.currentPx = baseTarget;
    return _spreadState.currentPx;
  }

  const shotTriggered = (
    kick > _spreadState.lastKick + 0.15 ||
    rise > _spreadState.lastRise + 0.005 ||
    cooldown > _spreadState.lastCooldown + 1.0
  );

  if (shotTriggered) {
    const wepKick = (wep && typeof wep.kickbackDistance === 'number' && wep.kickbackDistance > 0) ? wep.kickbackDistance : 2.5;
    const wepRise = (wep && typeof wep.muzzleRise === 'number' && wep.muzzleRise > 0) ? wep.muzzleRise : 0.05;
    let impulse = 2.0 + wepKick * 0.65 + wepRise * 18.0;
    if (impulse > 10.5) impulse = 10.5;
    _spreadState.bloomPx += impulse;
    if (_spreadState.bloomPx > 14.0) _spreadState.bloomPx = 14.0;
  }

  _spreadState.lastKick = kick;
  _spreadState.lastRise = rise;
  _spreadState.lastCooldown = cooldown;

  // Wygaszanie bloomu po zaprzestaniu ognia
  const bloomDecay = Math.pow(0.84, step);
  _spreadState.bloomPx *= bloomDecay;
  if (_spreadState.bloomPx < 0.05) _spreadState.bloomPx = 0;

  // Lekki udzial zywego odrzutu broni (bez podwojnego skoku)
  let recoilLive = kick * 0.45 + rise * 8.0;
  if (recoilLive > 6.5) recoilLive = 6.5;

  let targetPx = baseTarget + _spreadState.bloomPx + recoilLive;
  if (targetPx > CROSSHAIR_MAX_SPREAD_PX) targetPx = CROSSHAIR_MAX_SPREAD_PX;
  if (targetPx < 0) targetPx = 0;

  // Szybkie rozszerzanie (reakcja na strzal), plynniejsze zwezanie jak w FPS
  const rate = targetPx > _spreadState.currentPx ? 0.52 : 0.20;
  const alpha = 1.0 - Math.pow(1.0 - rate, step);
  _spreadState.currentPx += (targetPx - _spreadState.currentPx) * alpha;
  if (Math.abs(targetPx - _spreadState.currentPx) < 0.03) {
    _spreadState.currentPx = targetPx;
  }
  return _spreadState.currentPx;
}

/**
 * Wspolna, bezalokacyjna funkcja rysujaca celownik (mecz + podglad w kreatorze).
 * ZERO shadowBlur, ZERO ctx.filter, ZERO gradientow, ZERO alokacji.
 */
export function renderCrosshairGraphic(ctx, x, y, settings, spreadPx, hitFlashAlpha = 0, colorOverride = null) {
  if (!ctx || typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return;
  }

  const cfg = settings || _settingsCache;
  const shape = isValidShape(cfg.shape) ? cfg.shape : CROSSHAIR_DEFAULTS.shape;
  const mainColor = (typeof colorOverride === 'string' && colorOverride)
    ? colorOverride
    : (typeof cfg.color === 'string' && cfg.color ? cfg.color : CROSSHAIR_DEFAULTS.color);
  const scale = ((typeof cfg.size === 'number' && Number.isFinite(cfg.size)) ? cfg.size : CROSSHAIR_DEFAULTS.size) * 0.01;
  const lineWidth = (typeof cfg.thickness === 'number' && Number.isFinite(cfg.thickness)) ? cfg.thickness : CROSSHAIR_DEFAULTS.thickness;
  const useOutline = (cfg.outline !== false);
  const useDynamic = (cfg.dynamicSpread !== false);
  const safeSpread = (useDynamic && typeof spreadPx === 'number' && Number.isFinite(spreadPx) && spreadPx > 0)
    ? (spreadPx > CROSSHAIR_MAX_SPREAD_PX ? CROSSHAIR_MAX_SPREAD_PX : spreadPx)
    : 0;

  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  if (shape === 'dot') {
    const dotR = (lineWidth * 0.85 + 0.8) * scale;
    const clampedDotR = dotR < 1.6 ? 1.6 : dotR;

    if (useDynamic) {
      const ringR = (6.0 + safeSpread * 0.85) * scale;
      const ringW = lineWidth * 0.65;
      const safeRingW = ringW < 1.0 ? 1.0 : ringW;
      if (useOutline) {
        ctx.strokeStyle = CROSSHAIR_RING_OUTLINE_COLOR;
        ctx.lineWidth = safeRingW + 2.0;
        ctx.beginPath();
        ctx.arc(x, y, ringR, 0, TWO_PI);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = mainColor;
      ctx.lineWidth = safeRingW;
      ctx.beginPath();
      ctx.arc(x, y, ringR, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 1.0;
    }

    if (useOutline) {
      ctx.fillStyle = CROSSHAIR_OUTLINE_COLOR;
      ctx.beginPath();
      ctx.arc(x, y, clampedDotR + 1.25, 0, TWO_PI);
      ctx.fill();
    }

    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.arc(x, y, clampedDotR, 0, TWO_PI);
    ctx.fill();
  } else if (shape === 'x_cross') {
    const innerGap = (4.5 + safeSpread * 0.72) * scale;
    const armLen = 7.5 * scale;
    const outerR = innerGap + armLen;

    const ix = innerGap * INV_SQRT2;
    const ox = outerR * INV_SQRT2;

    ctx.beginPath();
    ctx.moveTo(x - ox, y - ox); ctx.lineTo(x - ix, y - ix);
    ctx.moveTo(x + ix, y - ix); ctx.lineTo(x + ox, y - ox);
    ctx.moveTo(x - ox, y + ox); ctx.lineTo(x - ix, y + ix);
    ctx.moveTo(x + ix, y + ix); ctx.lineTo(x + ox, y + ox);

    if (useOutline) {
      ctx.strokeStyle = CROSSHAIR_OUTLINE_COLOR;
      ctx.lineWidth = lineWidth + 2.0;
      ctx.stroke();
    }

    ctx.strokeStyle = mainColor;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  } else {
    // Ksztalt 'default': pierscien + 4 ramiona osiowe + centralna kropka
    const gap = (4.0 + safeSpread * 0.72) * scale;
    const tickLen = 7.0 * scale;
    const ringR = (7.0 + (4.0 + safeSpread * 0.72) * 0.35) * scale;
    const dotR = (lineWidth * 0.75 + 0.5) * scale;
    const clampedDotR = dotR < 1.5 ? 1.5 : dotR;

    // Warstwa 1: kontrastowy ciemny obrys (bez shadowBlur)
    if (useOutline) {
      ctx.strokeStyle = CROSSHAIR_OUTLINE_COLOR;
      ctx.lineWidth = lineWidth + 2.0;
      ctx.beginPath();
      ctx.arc(x, y, ringR, 0, TWO_PI);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x - gap - tickLen, y); ctx.lineTo(x - gap, y);
      ctx.moveTo(x + gap, y); ctx.lineTo(x + gap + tickLen, y);
      ctx.moveTo(x, y - gap - tickLen); ctx.lineTo(x, y - gap);
      ctx.moveTo(x, y + gap); ctx.lineTo(x, y + gap + tickLen);
      ctx.stroke();

      ctx.fillStyle = CROSSHAIR_OUTLINE_COLOR;
      ctx.beginPath();
      ctx.arc(x, y, clampedDotR + 1.15, 0, TWO_PI);
      ctx.fill();
    }

    // Warstwa 2: glowny kolor celownika
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.arc(x, y, ringR, 0, TWO_PI);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x - gap - tickLen, y); ctx.lineTo(x - gap, y);
    ctx.moveTo(x + gap, y); ctx.lineTo(x + gap + tickLen, y);
    ctx.moveTo(x, y - gap - tickLen); ctx.lineTo(x, y - gap);
    ctx.moveTo(x, y + gap); ctx.lineTo(x, y + gap + tickLen);
    ctx.stroke();

    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.arc(x, y, clampedDotR, 0, TWO_PI);
    ctx.fill();
  }

  if (typeof hitFlashAlpha === 'number' && hitFlashAlpha > 0.01) {
    const alpha = hitFlashAlpha > 1 ? 1 : hitFlashAlpha;
    const hitInner = 3.5 * scale;
    const hitOuter = 9.0 * scale;
    const hi = hitInner * INV_SQRT2;
    const ho = hitOuter * INV_SQRT2;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - ho, y - ho); ctx.lineTo(x - hi, y - hi);
    ctx.moveTo(x + hi, y - hi); ctx.lineTo(x + ho, y - ho);
    ctx.moveTo(x - ho, y + ho); ctx.lineTo(x - hi, y + hi);
    ctx.moveTo(x + hi, y + hi); ctx.lineTo(x + ho, y + ho);
    ctx.stroke();
  }

  ctx.restore();
}
