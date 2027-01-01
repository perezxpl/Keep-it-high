// =========================================================================
// CAMERA.JS - SYSTEM ZARZĄDZANIA KAMERĄ I STRICT CAMERA CLAMPING
// Warstwa 1: Środowisko fizyczne / Silnik kamery
// =========================================================================

import { getCameraOverride, clearCameraOverride, computeFitBoundsCamera } from './cameraOverride.js';
import { CONFIG, ARENA_LEFT as CFG_ARENA_LEFT, ARENA_RIGHT as CFG_ARENA_RIGHT, isTouchDevice } from './config.js';
import { arena5State } from './arenas/arena5/state.js';
import { ARENA_4_CONFIG } from './arenas/arena4/layout.js';
import {
  cameraImpulseState,
  clearCameraTrauma,
  updateCameraImpulses,
  getCameraImpulseTransform,
  resetCameraImpulses
} from './camera/impulse.js';

let _cameraCanvas = null;
let _cameraGroundY = null;
let _cameraArenaId = 'ARENA_2';
let _cachedIsMobile = null;
let _cachedMobileSignature = '';

function getMobileDetectionSignature() {
  if (typeof window === 'undefined') return 'node';
  const touchFlag = (typeof window.isTouchDevice === 'boolean') ? window.isTouchDevice : !!isTouchDevice;
  const search = (window.location && window.location.search) ? window.location.search : '';
  return `${window.innerWidth || 0}x${window.innerHeight || 0}:${touchFlag ? 1 : 0}:${search}`;
}

export function isMobileDevice(forceRefresh = false) {
  if (typeof window === 'undefined') return false;
  const sig = getMobileDetectionSignature();
  if (_cachedIsMobile !== null && !forceRefresh && _cachedMobileSignature === sig) {
    return _cachedIsMobile;
  }

  let urlMobile = false;
  try {
    if (window.location && window.location.search) {
      const sp = new URLSearchParams(window.location.search);
      urlMobile = sp.has('mobile') || sp.has('touch');
    }
  } catch (_) {}

  if (urlMobile) {
    _cachedIsMobile = true;
    _cachedMobileSignature = sig;
    return true;
  }

  const touchFlag = (typeof window.isTouchDevice === 'boolean') ? window.isTouchDevice : !!isTouchDevice;
  const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '');
  const isSmallScreen = (window.innerWidth <= 850) || (window.innerHeight <= 520);
  const isPureTouch = (typeof window.matchMedia === 'function') &&
    window.matchMedia('(pointer: coarse)').matches &&
    !window.matchMedia('(pointer: fine)').matches;

  _cachedIsMobile = isMobileUA || (touchFlag && isSmallScreen) || isPureTouch;
  _cachedMobileSignature = sig;
  return _cachedIsMobile;
}

/**
 * Zwraca true wylacznie wtedy, gdy aktywny jest tryb mobilny / sterowanie dotykowe (z widocznymi drazkami).
 * Na desktopie (mysz/klawiatura/pad bez aktywnego touch UI) zawsze zwraca false.
 */
export function isTouchCameraActive() {
  if (typeof window === 'undefined') return false;
  try {
    if (window.location && window.location.search) {
      const sp = new URLSearchParams(window.location.search);
      if (sp.has('mobile') || sp.has('touch')) return true;
    }
  } catch (_) {}

  const touchFlag = (typeof window.isTouchDevice === 'boolean') ? window.isTouchDevice : !!isTouchDevice;
  if (!touchFlag) return false;

  const sticksActive = Boolean((window.leftStick && window.leftStick.active) || (window.rightStick && window.rightStick.active));
  return isMobileDevice() || sticksActive;
}

/**
 * Wylicza bezpieczne strefy kciukow i marginesy overscrollu w oparciu o geometrie drazkow z js/mobileControls.js.
 */
export function getMobileThumbSafeMetrics(canvasWidth, canvasHeight, zoom = 0.5) {
  const W = Math.max(320, canvasWidth || 844);
  const H = Math.max(240, canvasHeight || 390);
  const safeZoom = Math.max(0.25, zoom || 0.5);
  const viewWidth = W / safeZoom;
  const viewHeight = H / safeZoom;

  const leftBaseX = Math.round(Math.min(135, Math.max(95, W * 0.14)));
  const leftBaseY = Math.round(H - Math.min(135, Math.max(95, H * 0.28)));
  const leftR = 55;

  const rightBaseX = Math.round(W - Math.min(135, Math.max(95, W * 0.14)));
  const rightBaseY = Math.round(H - Math.min(135, Math.max(95, H * 0.28)));
  const rightR = 58;

  const bottomMargin = Math.max(40, Math.min(52, Math.round(H * 0.09)));
  const btnSpacing = Math.max(54, Math.min(60, Math.round(H * 0.125)));
  const firearmCenterY = Math.round(Math.round(H - bottomMargin) - 2 * btnSpacing);
  const firearmTopY = firearmCenterY - 26;

  const padScreen = 14;
  const leftThumbMaxX = leftBaseX + leftR + padScreen;
  const rightStickMinX = rightBaseX - rightR - padScreen;
  const rightClusterMinX = rightBaseX - 84 - 26 - padScreen;
  const rightSafeMinX = Math.min(rightStickMinX, rightBaseX - 84 - 26 - 6);
  const thumbTopY = Math.min(leftBaseY - leftR, rightBaseY - rightR, firearmTopY) - 10;

  // Bezpieczny margines boczny w swiecie: ok. 21-28% kadru (zaleznie od rozmiaru ekranu),
  // zeby cala sylwetka postaci przy scianie miescila sie obok drazkow i kieszeni broni
  const maxAllowedSide = viewWidth * 0.42;
  const safePadLeftWorld = Math.min(maxAllowedSide, Math.max(viewWidth * 0.21, (leftThumbMaxX + 10) / safeZoom));
  const safePadRightWorld = Math.min(maxAllowedSide, Math.max(viewWidth * 0.21, ((W - rightSafeMinX) + 8) / safeZoom));
  const safePadBottomWorld = (H - thumbTopY) / safeZoom;

  const overscrollLeftWorld = safePadLeftWorld;
  const overscrollRightWorld = safePadRightWorld;
  const overscrollBottomWorld = Math.max(viewHeight * 0.24, Math.min(viewHeight * 0.26, viewHeight * 0.25));

  return {
    leftBaseX,
    leftBaseY,
    leftR,
    rightBaseX,
    rightBaseY,
    rightR,
    leftThumbMaxX,
    rightStickMinX,
    rightClusterMinX,
    thumbTopY,
    safePadLeftWorld,
    safePadRightWorld,
    safePadBottomWorld,
    overscrollLeftWorld,
    overscrollRightWorld,
    overscrollBottomWorld
  };
}

let _cachedCamX = null;
let _cachedCamY = null;
let _hasCustomCamUrl = false;
if (typeof window !== 'undefined' && window.location) {
  try {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has('camX')) {
      _cachedCamX = Number(urlParams.get('camX'));
      _hasCustomCamUrl = true;
    }
    if (urlParams.has('camY')) {
      _cachedCamY = Number(urlParams.get('camY'));
      _hasCustomCamUrl = true;
    }
  } catch (_) {}
}

// =========================================================================
// UNIFIED ARENA CAMERA PROFILES (JEDNO ŹRÓDŁO PRAWDY DLA 4 AREN)
// =========================================================================
const ARENA5_ALIASES = new Set([
  'ARENA_5', 'ARENA-5', '5', 'PREFAB_TOWER', 'PREFABRYKATOR',
  'PREFABRYKATOR_ORBITALNY', 'SEKTOR_05'
]);

const ARENA3_ALIASES = new Set([
  'ARENA_3', 'ARENA-3', '3', 'ARENA_FOUNDRY', 'FOUNDRY',
  'AERO_REFINERY', 'AERO_RAFINERIA', 'AERO', 'SKY_DISTRICT',
  'PODNIEBNY_DYSTRYKT', 'JUNGLE', 'JUNGLE_ARENA', 'DZUNGLA', 'MILITARNA_DZUNGLA'
]);

const ARENA2_ALIASES = new Set([
  'ARENA_2', 'ARENA-2', '2', 'ARENA_2_PANDORA', 'ARENA_2_SECTOR_X',
  'SECTOR_X', 'SEKTOR_X', 'PANDORA', 'CYBER_STADIUM'
]);

const ARENA1_ALIASES = new Set([
  'ARENA_1', 'ARENA-1', '1', 'HALLELUJAH', 'HALLELUJAH_MOUNTAINS',
  'GORY_ALLELUJA', 'ALLELUJA'
]);

const ARENA4_ALIASES = new Set([
  'ARENA_4', 'ARENA-4', '4', 'ARENA_4_ORBITAL_BELT', 'ORBITAL_BELT', 'PAS_ORBITALNY',
  'ARENA_4_CANYON_DAM', 'ARENA_4_TILTED_WRECK', 'TILTED_WRECK', 'WRECK', 'PRZECHYLONY_WRAK', 'WRAK',
  'ARENA_6', 'ARENA-6', '6', 'ARENA_6_CANYON_DAM', 'CANYON_DAM', 'ZAPORA_KANIONU', 'ZAPORA', 'KANION',
  'SEKTOR_04', 'SECTOR_04', 'SEKTOR_06', 'SECTOR_06'
]);

export function normalizeCameraArenaKey(arenaId) {
  const key = String(arenaId || 'ARENA_2').trim().toUpperCase();
  if (ARENA5_ALIASES.has(key)) return 'ARENA_5';
  if (ARENA4_ALIASES.has(key)) return 'ARENA_4';
  if (ARENA3_ALIASES.has(key)) return 'ARENA_3';
  if (ARENA1_ALIASES.has(key)) return 'ARENA_1';
  if (ARENA2_ALIASES.has(key)) return 'ARENA_2';
  return 'ARENA_2';
}

export function getArenaCameraProfile(arenaId = getCameraArenaId()) {
  const key = normalizeCameraArenaKey(arenaId);
  const groundFloor = getCameraGroundY();

  if (key === 'ARENA_5') {
    return {
      key: 'ARENA_5',
      minX: 0,
      maxX: 1600,
      width: 1600,
      minY: -100000,
      maxY: 2000,
      height: 2000,
      baseFloorY: 1200,
      isVerticalTower: true,
      hardBottomY: null,
      lockTopZero: false,
      minZoomHeightLimit: null,
      elevAnchorDeltaPC: 0.15,
      elevAnchorDeltaMobile: 0.15,
      safeMarginTopRatio: 0.20,
      safeMarginBottomRatio: 0.16,
      safeMarginBottomMin: 70,
      getMinCamY: () => -100000,
      getMaxCamY: (viewHeight, _gf, a5FloorY) => (typeof a5FloorY === 'number' ? a5FloorY : 1200) - viewHeight,
      getMenuTarget: (isMobile) => ({
        centerX: 800,
        targetBottomY: isMobile ? 1290 : 1270,
        targetWorldHeight: isMobile ? 1040 : 1100,
        targetWorldWidth: isMobile ? 1550 : 1600
      })
    };
  }

  if (key === 'ARENA_3') {
    return {
      key: 'ARENA_3',
      minX: 0,
      maxX: 4400,
      width: 4400,
      minY: 0,
      maxY: 1400,
      height: 1400,
      baseFloorY: 1200,
      isVerticalTower: false,
      hardBottomY: 1400,
      lockTopZero: true,
      minZoomHeightLimit: 1400,
      elevAnchorDeltaPC: 0.23,
      elevAnchorDeltaMobile: 0.25,
      safeMarginTopRatio: 0.20,
      safeMarginBottomRatio: 0.18,
      safeMarginBottomMin: 75,
      getMinCamY: () => 0,
      getMaxCamY: (viewHeight) => Math.max(0, 1400 - viewHeight),
      getMenuTarget: (isMobile) => ({
        centerX: 2180,
        targetBottomY: isMobile ? 1380 : 1340,
        targetWorldHeight: isMobile ? 1160 : 1200,
        targetWorldWidth: isMobile ? 2200 : 2280
      })
    };
  }

  if (key === 'ARENA_4') {
    const a4 = (typeof window !== 'undefined' && window.getActiveArena?.()?.id === 'arena-4') ? window.getActiveArena() : ARENA_4_CONFIG;
    const minX4 = a4?.bounds?.minX ?? 0, maxX4 = a4?.bounds?.maxX ?? a4?.width ?? ARENA_4_CONFIG.width;
    const minY4 = a4?.bounds?.minY ?? 0, maxY4 = a4?.bounds?.maxY ?? a4?.height ?? ARENA_4_CONFIG.height;
    return {
      key: 'ARENA_4', minX: minX4, maxX: maxX4, width: maxX4 - minX4, minY: minY4, maxY: maxY4, height: maxY4 - minY4,
      baseFloorY: a4?.mainDeckY ?? ARENA_4_CONFIG.mainDeckY ?? 1986,
      isVerticalTower: false,
      hardBottomY: maxY4,
      lockTopZero: true,
      minZoomHeightLimit: maxY4 - minY4,
      elevAnchorDeltaPC: 0.22,
      elevAnchorDeltaMobile: 0.24,
      safeMarginTopRatio: 0.20,
      safeMarginBottomRatio: 0.18,
      safeMarginBottomMin: 75,
      getMinCamY: () => minY4,
      getMaxCamY: (viewHeight) => Math.max(minY4, maxY4 - viewHeight),
      getMenuTarget: (isMobile) => ({
        centerX: (minX4 + maxX4) * 0.5,
        targetBottomY: isMobile ? Math.round(maxY4 * 0.72) : Math.round(maxY4 * 0.70),
        targetWorldHeight: isMobile ? 1560 : 1680,
        targetWorldWidth: isMobile ? 2800 : 3000
      })
    };
  }

  if (key === 'ARENA_1') {
    return {
      key: 'ARENA_1',
      minX: 0,
      maxX: 4000,
      width: 4000,
      minY: 0,
      maxY: 4000,
      height: 4000,
      baseFloorY: 2100,
      isVerticalTower: false,
      hardBottomY: 4000,
      lockTopZero: true,
      minZoomHeightLimit: 1850,
      elevAnchorDeltaPC: 0.22,
      elevAnchorDeltaMobile: 0.24,
      safeMarginTopRatio: 0.20,
      safeMarginBottomRatio: 0.18,
      safeMarginBottomMin: 75,
      getMinCamY: () => 0,
      getMaxCamY: (viewHeight) => Math.max(0, 4000 - viewHeight),
      getMenuTarget: (isMobile) => ({
        centerX: 2000,
        targetBottomY: isMobile ? 2550 : 2480,
        targetWorldHeight: isMobile ? 1400 : 1480,
        targetWorldWidth: isMobile ? 2350 : 2480
      })
    };
  }

  // Domyślny profil: ARENA_2 (Toksyczne Scieki / Sektor X)
  return {
    key: 'ARENA_2',
    minX: 0,
    maxX: 4000,
    width: 4000,
    minY: 0,
    maxY: 2400,
    height: 2400,
    baseFloorY: 1760,
    isVerticalTower: false,
    hardBottomY: 2400,
    lockTopZero: true,
    minZoomHeightLimit: 2400,
    elevAnchorDeltaPC: 0.23,
    elevAnchorDeltaMobile: 0.25,
    safeMarginTopRatio: 0.20,
    safeMarginBottomRatio: 0.18,
    safeMarginBottomMin: 75,
    getMinCamY: () => 0,
    getMaxCamY: (viewHeight) => Math.max(0, 2400 - viewHeight),
    getMenuTarget: (isMobile) => ({
      centerX: 2000,
      targetBottomY: isMobile ? 2160 : 2120,
      targetWorldHeight: isMobile ? 1320 : 1400,
      targetWorldWidth: isMobile ? 2250 : 2380
    })
  };
}

export function calculateArena5Zoom(canvasWidth, canvasHeight, isMobile = isMobileDevice()) {
  const w = canvasWidth || 1920;
  const h = canvasHeight || 1080;
  const widthFillZoom = w / 1600;
  if (isMobile) {
    // Na bardzo niskich ekranach smartfonow w poziomie (np. 844x390) pilnujemy min. ~840px szybu w pionie,
    // aby zmiescic bezpieczna przestrzen ponad strefami kciukow i czytelny widok spadajacych klockow.
    if (w > h && h <= 430) {
      const lowLandscapeCap = Math.max(0.41, h / 840);
      return Math.round(Math.max(0.35, Math.min(1.8, Math.min(widthFillZoom, lowLandscapeCap))) * 1000) / 1000;
    }
    return Math.round(Math.max(0.35, Math.min(1.8, widthFillZoom)) * 1000) / 1000;
  }
  // Na bardzo szerokich monitorach (21:9 / 32:9) pilnujemy min. ~900px wysokości szybu w pionie
  const minVerticalViewCap = h / 900;
  const zoom = Math.max(0.35, Math.min(1.8, Math.min(widthFillZoom, minVerticalViewCap)));
  return Math.round(zoom * 1000) / 1000;
}

export function computeArenaMinZoom(profile, canvasWidth, canvasHeight, isMobile = isMobileDevice()) {
  const w = canvasWidth || 1920;
  const h = canvasHeight || 1080;
  if (!profile) return w / (CFG_ARENA_RIGHT - CFG_ARENA_LEFT);
  if (profile.isVerticalTower) {
    return calculateArena5Zoom(w, h, isMobile);
  }
  const minZoomX = w / profile.width;
  const minZoomY = (typeof profile.minZoomHeightLimit === 'number' && profile.minZoomHeightLimit > 0)
    ? (h / profile.minZoomHeightLimit)
    : 0;
  return Math.max(minZoomX, minZoomY);
}

/**
 * Dynamicznie oblicza optymalny bazowy zoom kamery dopasowany do rozmiaru, proporcji ekranu oraz areny.
 */
export function calculateOptimalBaseZoom(canvasWidth, canvasHeight, isMobile, arenaId = null) {
  const w = canvasWidth || (typeof window !== 'undefined' ? window.innerWidth : 1920);
  const h = canvasHeight || (typeof window !== 'undefined' ? window.innerHeight : 1080);
  const profile = arenaId ? getArenaCameraProfile(arenaId) : null;

  if (profile && profile.isVerticalTower) {
    return calculateArena5Zoom(w, h, isMobile);
  }

  let baseZoom;
  if (isMobile) {
    // Proporcjonalne dopasowanie dla smartfonów (16:9..20:9) i tabletów (4:3..16:10)
    const minDim = Math.min(w, h);
    const t = Math.max(0, Math.min(1, (minDim - 380) / 380));
    const isLowLandscape = (w > h && h <= 430);
    const baseTargetH = isLowLandscape ? 860 : 780;
    const targetWorldW = 1660 + t * 440; // 1660 -> 2100
    const targetWorldH = baseTargetH + t * (1300 - baseTargetH);
    const zoomByAspect = Math.min(w / targetWorldW, h / targetWorldH);
    const minReadable = (w < h) ? 0.36 : (isLowLandscape ? 0.42 : 0.45);
    baseZoom = Math.max(minReadable, Math.min(0.66, zoomByAspect));
  } else {
    // Złoty standard 16:9: 1920x1080 -> 0.75 (2560 x 1440 px w świecie)
    const zoomRefW = w / 2560;
    const zoomRefH = h / 1440;
    const rawZoom = Math.min(zoomRefW, zoomRefH);

    let zoomByViewport;
    if (rawZoom >= 0.75) {
      zoomByViewport = rawZoom;
    } else {
      // Mniejsze okna PC, laptopy 720p i proporcje 4:3: płynne przejście z ochroną czytelności postaci
      const blended = 0.30 + (rawZoom / 0.75) * (0.75 - 0.30);
      zoomByViewport = Math.max(0.46, blended);
    }

    // Ochrona przed zbyt szerokim polem widzenia na monitorach Ultrawide (21:9 / 32:9)
    const maxAllowedWorldWidth = 2720;
    const zoomByWidthCap = w / maxAllowedWorldWidth;
    baseZoom = Math.max(zoomByViewport, zoomByWidthCap);
  }

  if (profile) {
    const arenaMinZoom = computeArenaMinZoom(profile, w, h, isMobile);
    baseZoom = Math.max(arenaMinZoom, baseZoom);
  }

  return Math.round(baseZoom * 1000) / 1000;
}

const initialCanvasW = typeof window !== 'undefined' ? window.innerWidth : 1920;
const initialCanvasH = typeof window !== 'undefined' ? window.innerHeight : 1080;
const initialMobile = isMobileDevice();
const initialDefaultZoom = calculateOptimalBaseZoom(initialCanvasW, initialCanvasH, initialMobile);

export function setCameraCanvas(c) {
  _cameraCanvas = c;
  updateCanvasDimensionsCache();
}

export function getCameraCanvas() {
  if (_cameraCanvas) return _cameraCanvas;
  if (typeof document !== 'undefined') {
    return document.getElementById('game') || document.getElementById('gameCanvas') || document.querySelector('canvas');
  }
  return null;
}

export function setCameraGroundY(val) {
  _cameraGroundY = val;
}

export function getCameraGroundY() {
  if (typeof _cameraGroundY === 'number') return _cameraGroundY;
  return 1000;
}

export function setCameraArenaId(id) {
  if (id) {
    if (_cameraArenaId !== id) clearCameraOverride();
    _cameraArenaId = id;
    camera.activeArenaId = id;
  }
}

export function getCameraArenaId() {
  return camera.activeArenaId || _cameraArenaId || 'ARENA_2';
}

/**
 * Stan globalny kamery
 */
export const camera = {
  x: CFG_ARENA_LEFT,
  y: 0,
  targetX: CFG_ARENA_LEFT,
  targetY: 0,
  zoom: initialDefaultZoom,
  targetZoom: initialDefaultZoom,
  minZoom: initialDefaultZoom,
  lerpSpeed: 0.08,
  smoothSpeed: 0.08,
  smoothPos: 0.08,
  smoothZoom: 0.04,
  viewWidth: 1920,
  viewHeight: 1080,
  shakeIntensity: 0,
  shakeDecay: 0.82,
  shakeX: 0,
  shakeY: 0,
  activeArenaId: 'ARENA_2',
  mouseScreenX: null,
  mouseScreenY: null,
  aimLeadX: 0,
  aimLeadY: 0,
  aimZoomFactor: 0,
  aimZoomHoldFrames: 0,
  sniperZoomFactor: 1.0,
  sniperZoomHoldFrames: 0
};

if (typeof window !== 'undefined') {
  window.camera = camera;
}

export const mouseScreenPos = {
  x: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 960,
  y: typeof window !== 'undefined' ? window.innerHeight * 0.5 : 540,
  active: false
};

export function setCameraMouseScreenPos(x, y) {
  if (typeof x === 'number' && typeof y === 'number') {
    camera.mouseScreenX = x;
    camera.mouseScreenY = y;
    mouseScreenPos.x = x;
    mouseScreenPos.y = y;
    mouseScreenPos.active = true;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('mousemove', (e) => {
    mouseScreenPos.x = e.clientX;
    mouseScreenPos.y = e.clientY;
    mouseScreenPos.active = true;
    camera.mouseScreenX = e.clientX;
    camera.mouseScreenY = e.clientY;
  }, { passive: true });
}

export let devZoomLevel = null; // null = dynamiczny zoom gry, liczba = stały zoom DEV
export function setDevZoom(val) {
  devZoomLevel = val !== null ? Math.max(0.35, Math.min(3.5, val)) : null;
}
if (typeof window !== 'undefined') {
  window.setDevZoom = setDevZoom;
}

// Legacy global shake hooks keep camera.shakeIntensity for API compatibility without
// turning on 159 unfiltered bot/world callers (previously invisible in main.js).
export function triggerScreenShake(intensity) {
  if (typeof window !== 'undefined' && window.uiManager?.settings?.screenShake === false) return;
  if (typeof window !== 'undefined' && (window.GAME_STATE?.current === 'MENU' || window.gameState === 'MENU' || window.isMenuShowcase)) return;
  if (typeof intensity !== 'number' || !Number.isFinite(intensity) || intensity <= 0) return;
  camera.shakeIntensity = Math.min(26, Math.max(camera.shakeIntensity || 0, intensity));
}

export function shakeImpulse(intensity = 14, duration = 0.15) {
  if (typeof window !== 'undefined' && window.uiManager?.settings?.screenShake === false) return;
  if (typeof window !== 'undefined' && (window.GAME_STATE?.current === 'MENU' || window.gameState === 'MENU' || window.isMenuShowcase)) return;
  if (typeof intensity !== 'number' || !Number.isFinite(intensity) || intensity <= 0) return;
  camera.shakeDecay = (typeof duration === 'number' && duration <= 0.25) ? 0.72 : 0.85;
  camera.shakeIntensity = Math.min(32, Math.max(camera.shakeIntensity || 0, intensity));
}
camera.shakeImpulse = shakeImpulse;

Object.defineProperty(camera, 'shake', {
  get() { return this.shakeIntensity || 0; },
  set(val) {
    if (typeof window !== 'undefined' && (window.GAME_STATE?.current === 'MENU' || window.gameState === 'MENU' || window.isMenuShowcase)) {
      resetCameraImpulses();
      this.shakeIntensity = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      return;
    }
    const next = (typeof val === 'number' && Number.isFinite(val)) ? Math.min(32, Math.max(0, val)) : 0;
    if (next <= 0) {
      clearCameraTrauma();
      this.shakeX = 0;
      this.shakeY = 0;
    } else if (next < cameraImpulseState.trauma) {
      cameraImpulseState.trauma = next;
    }
    this.shakeIntensity = next;
  },
  configurable: true
});

let _cachedLogicalWidth = 0;
let _cachedLogicalHeight = 0;

export function updateCanvasDimensionsCache() {
  const c = getCameraCanvas();
  if (c && c.clientWidth > 0 && c.clientHeight > 0) {
    _cachedLogicalWidth = c.clientWidth;
    _cachedLogicalHeight = c.clientHeight;
    return;
  }
  const vv = (typeof window !== 'undefined' && window.visualViewport) ? window.visualViewport : null;
  if (vv && vv.width > 0 && vv.height > 0) {
    _cachedLogicalWidth = Math.ceil(vv.width);
    _cachedLogicalHeight = Math.ceil(vv.height);
    return;
  }
  if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
    _cachedLogicalWidth = window.innerWidth;
    _cachedLogicalHeight = window.innerHeight;
    return;
  }
  const isTouchMobile = typeof window !== 'undefined' && window.innerWidth <= 1024 && (('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0));
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio && isTouchMobile) ? Math.min(window.devicePixelRatio, 1.25) : 1.0;
  if (c && c.width && c.height && dpr > 0) {
    _cachedLogicalWidth = c.width / dpr;
    _cachedLogicalHeight = c.height / dpr;
    return;
  }
  _cachedLogicalWidth = 1920;
  _cachedLogicalHeight = 1080;
}

if (typeof window !== 'undefined') {
  const refreshDims = () => {
    _cachedIsMobile = null;
    isMobileDevice();
    updateCanvasDimensionsCache();
  };
  window.addEventListener('resize', refreshDims, { passive: true });
  window.addEventListener('orientationchange', refreshDims, { passive: true });
}

export function getCanvasLogicalWidth() {
  if (_cachedLogicalWidth <= 0) updateCanvasDimensionsCache();
  return _cachedLogicalWidth;
}

export function getCanvasLogicalHeight() {
  if (_cachedLogicalHeight <= 0) updateCanvasDimensionsCache();
  return _cachedLogicalHeight;
}

/**
 * 1. Pobranie dokładnych współrzędnych granic areny (World Bounds)
 */
export function getArenaBounds() {
  const profile = getArenaCameraProfile(getCameraArenaId());
  return {
    minX: profile.minX,
    maxX: profile.maxX,
    arenaWidth: profile.width,
    minY: profile.minY,
    maxY: profile.maxY
  };
}

export const world = {
  get bounds() {
    return getArenaBounds();
  },
  initialState: null,
  resetArena() {
    if (typeof this._resetArenaFn === 'function') {
      this._resetArenaFn();
    }
  },
  saveInitialState() {
    if (typeof this._saveSnapshotFn === 'function') {
      this._saveSnapshotFn();
    }
  }
};

export function computeEffectiveCameraBounds(profile, canvasWidth, canvasHeight, viewWidth, viewHeight, zoom, groundFloor, a5FloorY, a5MinCam, isTouchCam) {
  const arenaWidth = profile.width;
  if (!isTouchCam) {
    let minCamX, maxCamX;
    if (viewWidth < arenaWidth && !profile.isVerticalTower) {
      minCamX = profile.minX;
      maxCamX = profile.maxX - viewWidth;
    } else if (viewWidth >= arenaWidth) {
      minCamX = (profile.minX + profile.maxX - viewWidth) * 0.5;
      maxCamX = minCamX;
    } else {
      minCamX = profile.minX;
      maxCamX = profile.minX;
    }

    let minCamY = profile.getMinCamY(viewHeight, groundFloor);
    const maxCamY = (profile.isVerticalTower && a5MinCam !== null && typeof a5MinCam === 'number')
      ? a5MinCam
      : profile.getMaxCamY(viewHeight, groundFloor, a5FloorY);
    if (maxCamY < minCamY) minCamY = maxCamY;

    return {
      minCamX,
      maxCamX,
      minCamY,
      maxCamY,
      thumbMetrics: null,
      isCenteredX: (profile.isVerticalTower || viewWidth >= arenaWidth)
    };
  }

  const thumbMetrics = getMobileThumbSafeMetrics(canvasWidth, canvasHeight, zoom);
  const noOverscrollA4 = (profile.key === 'ARENA_4');
  const extLeft = noOverscrollA4 ? profile.minX : (profile.minX - thumbMetrics.overscrollLeftWorld);
  const extRight = noOverscrollA4 ? profile.maxX : (profile.maxX + thumbMetrics.overscrollRightWorld);
  let minCamX, maxCamX, isCenteredX = false;
  if (viewWidth < (extRight - extLeft)) {
    minCamX = extLeft;
    maxCamX = extRight - viewWidth;
  } else {
    minCamX = (profile.minX + profile.maxX - viewWidth) * 0.5;
    maxCamX = minCamX;
    isCenteredX = true;
  }
  const minCamY = profile.getMinCamY(viewHeight, groundFloor);
  const baseMaxCamY = (profile.isVerticalTower && a5MinCam !== null && typeof a5MinCam === 'number')
    ? a5MinCam
    : profile.getMaxCamY(viewHeight, groundFloor, a5FloorY);
  const overscrollBottom = noOverscrollA4
    ? 0
    : (profile.isVerticalTower ? Math.max(viewHeight * 0.45, thumbMetrics.safePadBottomWorld + 45) : thumbMetrics.overscrollBottomWorld);
  const maxCamY = Math.max(minCamY, baseMaxCamY + overscrollBottom);
  return { minCamX, maxCamX, minCamY, maxCamY, thumbMetrics, isCenteredX };
}

function clampHorizontalCamera(cam, arenaLeft, arenaRight, viewWidth, isVerticalTower) {
  const arenaWidth = arenaRight - arenaLeft;
  if (viewWidth < arenaWidth && !isVerticalTower) {
    cam.x = Math.max(arenaLeft, Math.min(cam.x, arenaRight - viewWidth));
    cam.targetX = Math.max(arenaLeft, Math.min(cam.targetX, arenaRight - viewWidth));
  } else if (viewWidth >= arenaWidth) {
    const centeredX = (arenaLeft + arenaRight - viewWidth) * 0.5;
    cam.x = centeredX;
    cam.targetX = centeredX;
  } else {
    cam.x = arenaLeft;
    cam.targetX = arenaLeft;
  }
}

/**
 * Twarde, natychmiastowe obcięcie współrzędnych kamery w granicach areny
 */
export function clampCamera(cam = camera) {
  const profile = getArenaCameraProfile(getCameraArenaId());
  const canvasWidth = getCanvasLogicalWidth();
  const canvasHeight = getCanvasLogicalHeight();
  const isMobile = isMobileDevice();
  const isTouchCam = isTouchCameraActive();
  const minZoom = computeArenaMinZoom(profile, canvasWidth, canvasHeight, isMobile);
  const ov = getCameraOverride();
  const isFreeOv = !!(ov && ov.active && (ov.fitBounds || ov.absoluteZoom !== null));
  const effMinZoom = isFreeOv ? Math.min(minZoom, ov.minZoomFloor || 0.08) : minZoom;
  if (cam.zoom < effMinZoom) cam.zoom = effMinZoom;
  if (cam.targetZoom < effMinZoom) cam.targetZoom = effMinZoom;
  cam.minZoom = effMinZoom;

  const viewWidth = canvasWidth / cam.zoom;
  const viewHeight = canvasHeight / cam.zoom;
  cam.viewWidth = viewWidth;
  cam.viewHeight = viewHeight;
  if (isFreeOv) return;

  const groundFloor = getCameraGroundY();
  const a5FloorY = (arena5State && typeof arena5State.currentFloorY === 'number')
    ? arena5State.currentFloorY
    : (typeof window !== 'undefined' ? (window.arena5State?.currentFloorY ?? 1200) : 1200);
  const a5MinCam = (arena5State && typeof arena5State.minCameraY === 'number')
    ? arena5State.minCameraY
    : (typeof window !== 'undefined' ? window.arena5State?.minCameraY : null);

  const bounds = computeEffectiveCameraBounds(
    profile, canvasWidth, canvasHeight, viewWidth, viewHeight, cam.zoom,
    groundFloor, a5FloorY, a5MinCam, isTouchCam
  );

  cam.x = Math.max(bounds.minCamX, Math.min(cam.x, bounds.maxCamX));
  cam.targetX = Math.max(bounds.minCamX, Math.min(cam.targetX, bounds.maxCamX));
  cam.y = Math.max(bounds.minCamY, Math.min(cam.y, bounds.maxCamY));
  cam.targetY = Math.max(bounds.minCamY, Math.min(cam.targetY, bounds.maxCamY));
}

function computeSmallScreenFactor(canvasWidth, canvasHeight, baseZoom, isMobile) {
  if (isMobile) {
    return canvasHeight <= 650 ? 1.0 : 0.75;
  }
  const baseViewW = canvasWidth / Math.max(0.25, baseZoom);
  const baseViewH = canvasHeight / Math.max(0.25, baseZoom);
  const wShort = Math.max(0, Math.min(1, (2400 - baseViewW) / 800));
  const hShort = Math.max(0, Math.min(1, (1320 - baseViewH) / 500));
  const physSmall = Math.max(0, Math.min(1, (1360 - canvasWidth) / 460));
  return Math.max(wShort, hShort, physSmall);
}

function getScreenNormalizedMouse(canvasWidth, canvasHeight) {
  let rawMouseX = (typeof camera.mouseScreenX === 'number') ? camera.mouseScreenX : mouseScreenPos.x;
  let rawMouseY = (typeof camera.mouseScreenY === 'number') ? camera.mouseScreenY : mouseScreenPos.y;

  const c = getCameraCanvas();
  if (c && typeof c.getBoundingClientRect === 'function') {
    const rect = c.getBoundingClientRect();
    rawMouseX -= rect.left;
    rawMouseY -= rect.top;
  }

  const screenCenterX = canvasWidth * 0.5;
  const screenCenterY = canvasHeight * 0.5;
  if (screenCenterX <= 0 || screenCenterY <= 0) {
    return { filteredX: 0, filteredY: 0 };
  }

  const normX = Math.max(-1, Math.min(1, (rawMouseX - screenCenterX) / screenCenterX));
  const normY = Math.max(-1, Math.min(1, (rawMouseY - screenCenterY) / screenCenterY));
  const deadzone = 0.08;
  const filteredX = Math.abs(normX) > deadzone ? (normX - Math.sign(normX) * deadzone) / (1 - deadzone) : 0;
  const filteredY = Math.abs(normY) > deadzone ? (normY - Math.sign(normY) * deadzone) / (1 - deadzone) : 0;
  return { filteredX, filteredY };
}

function computeVerticalAimLead(dirY, viewHeight, elev, isSniperActive) {
  if (!dirY) return 0;
  const sniperMult = isSniperActive ? (CONFIG.CAMERA_SNIPER_LEAD_MULT || 1.28) : 1.0;
  if (dirY < 0) {
    const maxRatio = Math.min(0.38, 0.33 * sniperMult);
    const maxLeadY = Math.min(viewHeight * maxRatio, 560 * sniperMult);
    return dirY * maxLeadY;
  }
  const baseRatio = 0.25 + elev * 0.03;
  const maxRatio = Math.min(0.33, baseRatio * sniperMult);
  const maxLeadY = Math.min(viewHeight * maxRatio, 460 * sniperMult);
  return dirY * maxLeadY;
}

/**
 * Główna funkcja aktualizacji kamery z zachowaniem rygorystycznego clampingu
 */
export function updateCamera(player, ball, options = {}) {
  if (typeof window !== 'undefined' && (window._collisionEditorFreeCam || window._arena1EditorFreeCam)) {
    const profile = getArenaCameraProfile(getCameraArenaId());
    const W = getCanvasLogicalWidth();
    const H = getCanvasLogicalHeight();
    const z = Math.max(0.28, Math.min(2.0, camera.zoom || 0.8));
    camera.zoom = z;
    camera.viewWidth = W / z;
    camera.viewHeight = H / z;
    const minX = (profile?.minX ?? 0) - 350;
    const maxX = (profile?.maxX ?? 4000) + 350 - camera.viewWidth;
    const minY = (profile?.minY ?? -400) - 300;
    const maxY = (profile?.maxY ?? 4000) + 300 - camera.viewHeight;
    camera.x = Math.max(minX, Math.min(Math.max(minX, maxX), camera.x));
    camera.y = Math.max(minY, Math.min(Math.max(minY, maxY), camera.y));
    return;
  }

  if (typeof window !== 'undefined' && (window.GAME_STATE?.current === 'MENU' || window.gameState === 'MENU' || window.isMenuShowcase)) {
    if (!window.isMenuShowcase) {
      updateMenuCamera();
    }
    return;
  }

  const profile = getArenaCameraProfile(getCameraArenaId());
  const ARENA_LEFT = profile.minX;
  const ARENA_RIGHT = profile.maxX;
  const arenaWidth = profile.width;

  const canvasWidth = getCanvasLogicalWidth();
  const canvasHeight = getCanvasLogicalHeight();
  const isMobile = isMobileDevice();
  const isTouchCam = isTouchCameraActive();
  const minZoom = computeArenaMinZoom(profile, canvasWidth, canvasHeight, isMobile);

  const curWeapon = player?.currentWeapon || null;
  const isSniperActive = !player?.isHolstered && (curWeapon?.id === 'SNIPER');
  const isNonThrownMelee = !player?.isHolstered && !!(curWeapon?.isMelee && curWeapon.id !== 'AXE');
  const disableAimLead = !!(options && options.disableAimLead);

  // Wyliczenie wysokości gracza nad głównym poziomem gruntu (Altitude & Smoothed Elevation Factor)
  const groundFloor = getCameraGroundY();
  const baseFloorY = profile.baseFloorY;
  const focusEntity = (typeof window !== 'undefined' && window._cameraFocusTarget) ? window._cameraFocusTarget : player;
  const target = focusEntity || ball;
  const fallbackY = profile.key === 'ARENA_1' ? 2100 : (profile.key === 'ARENA_2' ? 1320 : groundFloor - 50);
  const rawTargetY = target ? (target.y !== undefined ? target.y : fallbackY) : fallbackY;
  const playerFootY = rawTargetY + (target && target.h ? target.h : 70);
  const altitude = Math.max(0, baseFloorY - playerFootY);

  const rawElevationFactor = Math.max(0, Math.min(1, (altitude - 140) / 560));
  if (typeof camera.elevationFactor !== 'number' || !camera._initialized) {
    camera.elevationFactor = rawElevationFactor;
  } else {
    camera.elevationFactor += (rawElevationFactor - camera.elevationFactor) * 0.075;
  }
  const elev = camera.elevationFactor;

  const optimalBaseZoom = calculateOptimalBaseZoom(canvasWidth, canvasHeight, isMobile, profile.key);
  const smallScreenFactor = computeSmallScreenFactor(canvasWidth, canvasHeight, optimalBaseZoom, isMobile);

  // Pomiar aktywności celowania (dotyk / pad / mysz) pod wyprzedzenie oraz lekkie oddalenie na małych ekranach
  const rs = (typeof window !== 'undefined' && window.rightStick) ? window.rightStick : null;
  const gp = (typeof window !== 'undefined' && window.gamepadState && window.gamepadState.connected) ? window.gamepadState : null;
  const hasActiveTouchStick = !!(rs && rs.active && typeof rs.power === 'number' && rs.power > 0.05);
  const hasActiveGamepadStick = !!(gp && gp.rightStick && gp.rightStick.magnitude > 0.18);
  const mouseMetrics = (!isMobile && !isTouchCam && !hasActiveGamepadStick) ? getScreenNormalizedMouse(canvasWidth, canvasHeight) : null;

  let rawAimZoom = 0;
  if (CONFIG.CAMERA_AIM_LEAD_ENABLED !== false && !disableAimLead && player && !player.isDead && !isNonThrownMelee && smallScreenFactor > 0) {
    if (hasActiveTouchStick) {
      rawAimZoom = Math.max(0, Math.min(1, (rs.power - 0.15) / 0.70));
    } else if (hasActiveGamepadStick) {
      rawAimZoom = Math.max(0, Math.min(1, (gp.rightStick.magnitude - 0.20) / 0.70));
    } else if (mouseMetrics) {
      const distNorm = Math.min(1, Math.hypot(mouseMetrics.filteredX, mouseMetrics.filteredY));
      if (player.isAiming || player.isShooting) {
        rawAimZoom = Math.max(0.55, distNorm);
      } else if (distNorm > 0.28) {
        rawAimZoom = Math.min(1, (distNorm - 0.28) / 0.62);
      }
    }
  }

  // Asymetryczne wygładzanie + krótkie podtrzymanie (eliminuje pompowanie kamery przy seriach strzałów)
  if (typeof camera.aimZoomFactor !== 'number' || !camera._initialized) {
    camera.aimZoomFactor = rawAimZoom;
    camera.aimZoomHoldFrames = rawAimZoom > 0.05 ? (CONFIG.CAMERA_AIM_ZOOM_HOLD_FRAMES || 24) : 0;
  } else if (rawAimZoom > 0.05) {
    camera.aimZoomHoldFrames = CONFIG.CAMERA_AIM_ZOOM_HOLD_FRAMES || 24;
    camera.aimZoomFactor += (rawAimZoom - camera.aimZoomFactor) * 0.09;
  } else if (camera.aimZoomHoldFrames > 0) {
    camera.aimZoomHoldFrames--;
  } else {
    camera.aimZoomFactor += (0 - camera.aimZoomFactor) * 0.035;
  }

  const isSpectating = !!(typeof window !== 'undefined' && window._cameraFocusTarget && window._cameraFocusTarget !== player);
  const canSniperZoom = !!(player && !player.isDead && isSniperActive && !isSpectating && !disableAimLead);
  let sniperAimActive = false;
  if (canSniperZoom) {
    if (hasActiveTouchStick || hasActiveGamepadStick) {
      camera.sniperZoomHoldFrames = 20;
      sniperAimActive = true;
    } else if (camera.sniperZoomHoldFrames > 0) {
      camera.sniperZoomHoldFrames--;
      sniperAimActive = true;
    } else if (mouseMetrics) {
      const mouseDist = Math.hypot(mouseMetrics.filteredX, mouseMetrics.filteredY);
      sniperAimActive = mouseDist > 0.05 || !!(player.isAiming || player.isShooting);
    }
  } else {
    camera.sniperZoomHoldFrames = 0;
  }
  const targetSniperFactor = sniperAimActive ? 0.83 : 1.0;
  if (typeof camera.sniperZoomFactor !== 'number' || !camera._initialized) {
    camera.sniperZoomFactor = targetSniperFactor;
  } else {
    const sniperLerp = targetSniperFactor < camera.sniperZoomFactor ? 0.08 : 0.07;
    camera.sniperZoomFactor += (targetSniperFactor - camera.sniperZoomFactor) * sniperLerp;
  }

  if (devZoomLevel !== null) {
    camera.targetZoom = Math.max(minZoom, devZoomLevel);
  } else if (profile.isVerticalTower) {
    camera.targetZoom = minZoom;
  } else {
    const maxAimOut = (typeof CONFIG.CAMERA_SMALL_SCREEN_AIM_ZOOM_OUT === 'number' ? CONFIG.CAMERA_SMALL_SCREEN_AIM_ZOOM_OUT : 0.15) * smallScreenFactor;
    const aimOut = camera.aimZoomFactor * maxAimOut;
    const elevOut = elev * (isMobile ? 0.25 : 0.10);
    const maxCombinedOut = isMobile ? 0.28 : 0.22;
    const combinedTacticalOut = Math.min(maxCombinedOut, elevOut + aimOut * (1.0 - elevOut * 0.55));
    const tacticalMult = 1.0 - combinedTacticalOut;

    const readabilityFloor = isMobile ? 0.35 : 0.38;
    const baseDesired = Math.max(readabilityFloor, optimalBaseZoom * tacticalMult);
    const desiredZoom = baseDesired * camera.sniperZoomFactor;
    camera.targetZoom = Math.max(minZoom, desiredZoom);
  }
  const _camOv = getCameraOverride();
  if (_camOv && _camOv.active && player && player.isDead) clearCameraOverride();
  const _ovFit = (_camOv && _camOv.active && _camOv.fitBounds) ? computeFitBoundsCamera(_camOv.fitBounds, canvasWidth, canvasHeight) : null;
  const _ovFree = !!(_camOv && _camOv.active && (_ovFit || _camOv.absoluteZoom !== null));
  const effMinZoom = _ovFree ? Math.min(minZoom, (_ovFit ? _ovFit.minZoomFloor : _camOv.minZoomFloor) || 0.08) : minZoom;
  if (_camOv && _camOv.active) {
    camera.targetZoom = _ovFit ? _ovFit.zoom : (_camOv.absoluteZoom !== null ? Math.max(effMinZoom, _camOv.absoluteZoom) : Math.max(minZoom, camera.targetZoom * (_camOv.zoomMult || 0.78)));
  }
  if (!camera._initialized) camera.zoom = camera.targetZoom;
  else camera.zoom += (camera.targetZoom - camera.zoom) * (_ovFree ? Math.max(camera.smoothZoom || 0.04, 0.11) : (camera.smoothZoom || 0.04));
  if (camera.zoom < effMinZoom) camera.zoom = effMinZoom;
  camera.minZoom = effMinZoom;

  const viewWidth = canvasWidth / camera.zoom;
  const viewHeight = canvasHeight / camera.zoom;
  camera.viewWidth = viewWidth;
  camera.viewHeight = viewHeight;

  // Dynamiczne wyprzedzenie celowania (Soldat-style Aim Look-Ahead)
  let aimLeadX = 0;
  let rawAimLeadY = 0;

  if (CONFIG.CAMERA_AIM_LEAD_ENABLED !== false && !disableAimLead && player && !player.isDead) {
    if (hasActiveGamepadStick) {
      const rx = gp.rightStick.x || 0;
      const ry = gp.rightStick.y || 0;
      const mag = gp.rightStick.magnitude || 0;
      const ratioX = isSniperActive ? 0.24 : 0.18;
      const maxLeadX = Math.min(viewWidth * ratioX, (CONFIG.CAMERA_AIM_MOBILE_MAX_LEAD_X || 340) * (isSniperActive ? 1.35 : 1.0));
      aimLeadX = rx * mag * maxLeadX;
      rawAimLeadY = computeVerticalAimLead(ry * mag, viewHeight, elev, isSniperActive);
    } else if (isMobile || isTouchCam) {
      if (hasActiveTouchStick) {
        const mobileRatioX = isSniperActive ? 0.26 : 0.20;
        const maxLeadX = Math.min(viewWidth * mobileRatioX, (CONFIG.CAMERA_AIM_MOBILE_MAX_LEAD_X || 340) * (isSniperActive ? 1.35 : 1.0));
        aimLeadX = (rs.axisX || 0) * rs.power * maxLeadX;
        rawAimLeadY = computeVerticalAimLead((rs.axisY || 0) * rs.power, viewHeight, elev, isSniperActive);
      } else {
        const facingDir = (typeof player.facing === 'number') ? player.facing : 1;
        aimLeadX = facingDir * 40;
        rawAimLeadY = 0;
      }
    } else if (mouseMetrics) {
      const leadMult = isSniperActive ? (CONFIG.CAMERA_SNIPER_LEAD_MULT || 1.40) : 1.0;
      const maxLeadX = (CONFIG.CAMERA_AIM_MAX_LEAD_X || 180) * leadMult;
      const hasAimAngle = typeof player.aimAngle === 'number' && Number.isFinite(player.aimAngle);
      const sinAimY = hasAimAngle ? Math.sin(player.aimAngle) : 0;
      const aimDirY = hasAimAngle
        ? Math.max(-1, Math.min(1, sinAimY * 0.80 + mouseMetrics.filteredY * 0.20))
        : mouseMetrics.filteredY;

      aimLeadX = mouseMetrics.filteredX * maxLeadX;
      rawAimLeadY = computeVerticalAimLead(aimDirY, viewHeight, elev, isSniperActive);
    }
  }

  if (!camera._initialized || typeof camera.aimLeadY !== 'number') {
    camera.aimLeadY = rawAimLeadY;
  } else {
    const aimLerpY = Math.abs(rawAimLeadY) > 0.5 ? 0.16 : 0.12;
    camera.aimLeadY += (rawAimLeadY - camera.aimLeadY) * aimLerpY;
    if (Math.abs(rawAimLeadY) < 0.01 && Math.abs(camera.aimLeadY) < 0.25) {
      camera.aimLeadY = 0;
    }
  }
  const aimLeadY = camera.aimLeadY;
  camera.aimLeadX = aimLeadX;

  const targetX = target ? (target.x + (target.w ? target.w / 2 : 0)) : (camera.x + viewWidth / 2);
  const targetVx = (target && typeof target.vx === 'number') ? target.vx : 0;

  const maxVelLead = 65;
  const rawVelLead = targetVx * (isMobile ? 3.5 : 4.5);
  const lookAhead = Math.max(-maxVelLead, Math.min(maxVelLead, rawVelLead));

  const a5FloorY = (arena5State && typeof arena5State.currentFloorY === 'number')
    ? arena5State.currentFloorY
    : (typeof window !== 'undefined' ? (window.arena5State?.currentFloorY ?? 1200) : 1200);
  const a5MinCam = (arena5State && typeof arena5State.minCameraY === 'number')
    ? arena5State.minCameraY
    : (typeof window !== 'undefined' ? window.arena5State?.minCameraY : null);

  const effBounds = computeEffectiveCameraBounds(
    profile, canvasWidth, canvasHeight, viewWidth, viewHeight, camera.zoom,
    groundFloor, a5FloorY, a5MinCam, isTouchCam
  );
  const { minCamX, maxCamX, minCamY, maxCamY, thumbMetrics, isCenteredX } = effBounds;

  let targetCamX;
  if (isCenteredX) {
    targetCamX = minCamX;
  } else {
    targetCamX = (targetX + lookAhead + aimLeadX) - (viewWidth / 2);
    targetCamX = Math.max(minCamX, Math.min(targetCamX, maxCamX));
  }

  // Dynamiczna kotwica wysokościowa (Altitude-Based Vertical Framing)
  // W trybie dotykowym postac jest przesunieta wyzej (~42-45% wysokosci ekranu), poza dolne strefy kciukow.
  const targetY = rawTargetY;
  const targetHalfH = (target && target.h) ? (target.h * 0.5) : 35;
  let targetCamY;
  if (isTouchCam) {
    const mobileAnchor = 0.43 - (elev * 0.08);
    const pCenterTargetY = rawTargetY + targetHalfH;
    targetCamY = (pCenterTargetY + aimLeadY) - (viewHeight * mobileAnchor);
  } else {
    const elevDelta = isMobile ? profile.elevAnchorDeltaMobile : profile.elevAnchorDeltaPC;
    const verticalAnchor = 0.65 - (elev * elevDelta);
    targetCamY = (targetY + aimLeadY) - (viewHeight * verticalAnchor);
    if (profile.isVerticalTower) {
      const floorCamY = a5FloorY - viewHeight;
      const pCenterY = (player && !player.isDead) ? (player.y + (player.h ? player.h / 2 : 35)) : targetY;
      const playerTargetCamY = (pCenterY + aimLeadY) - (viewHeight * 0.55);
      targetCamY = Math.max(-100000, Math.min(floorCamY, playerTargetCamY));
    }
  }

  targetCamY = Math.max(minCamY, Math.min(targetCamY, maxCamY));

  // Plynny wspolczynnik celowania w gore (0..1) do odblokowania dolnego marginesu
  const isActivelyAimingUp = !!(focusEntity && !focusEntity.isDead && (hasActiveTouchStick || hasActiveGamepadStick || focusEntity.isAiming || focusEntity.isShooting));
  const hasFocusAimAngle = isActivelyAimingUp && typeof focusEntity.aimAngle === 'number' && Number.isFinite(focusEntity.aimAngle);
  const sinUpAim = hasFocusAimAngle ? Math.sin(focusEntity.aimAngle) : 0;
  const angleUpFactor = sinUpAim < -0.15 ? Math.min(1, (-sinUpAim - 0.15) / 0.70) : 0;
  const leadUpFactor = aimLeadY < 0 ? Math.min(1, (-aimLeadY) / Math.max(1, viewHeight * 0.26)) : 0;
  const upAimFactor = Math.max(leadUpFactor, angleUpFactor * 0.5);

  // ZABEZPIECZENIE CELU KAMERY (Target Player Box + ochrona przed look-ahead w strefe kciukow)
  if (focusEntity && !focusEntity.isDead) {
    const halfW = focusEntity.w ? (focusEntity.w * 0.5) : 12;
    const halfH = focusEntity.h ? (focusEntity.h * 0.5) : 35;
    const pX = focusEntity.x + halfW;
    const pY = focusEntity.y + halfH;
    const topMarginRatio = profile.isVerticalTower ? profile.safeMarginTopRatio : Math.max(0.20, profile.safeMarginTopRatio - (elev * 0.04));
    const safeMarginTop = Math.max(isMobile ? 55 : 68, viewHeight * topMarginRatio);
    const baseSafeMarginBottom = isTouchCam
      ? Math.max(profile.safeMarginBottomMin, viewHeight * 0.20, thumbMetrics.safePadBottomWorld + halfH + 8)
      : Math.max(profile.safeMarginBottomMin, viewHeight * Math.max(0.20, profile.safeMarginBottomRatio));
    const upSafeMarginBottom = Math.max(48, viewHeight * 0.14 + halfH);
    const safeMarginBottom = baseSafeMarginBottom + (upSafeMarginBottom - baseSafeMarginBottom) * upAimFactor;

    targetCamY = Math.max(pY - viewHeight + safeMarginBottom, Math.min(targetCamY, pY - safeMarginTop));
    if (isTouchCam && !isCenteredX) {
      const safeMarginLeft = thumbMetrics.safePadLeftWorld + halfW;
      const safeMarginRight = thumbMetrics.safePadRightWorld + halfW;
      targetCamX = Math.max(pX - viewWidth + safeMarginRight, Math.min(targetCamX, pX - safeMarginLeft));
    }
    targetCamX = Math.max(minCamX, Math.min(targetCamX, maxCamX));
    targetCamY = Math.max(minCamY, Math.min(targetCamY, maxCamY));
  }

  if (_ovFree) {
    const ovCx = _ovFit ? _ovFit.cx : _camOv.x;
    const ovCy = _ovFit ? _ovFit.cy : _camOv.y;
    targetCamX = ovCx - viewWidth * 0.5;
    targetCamY = ovCy - viewHeight * 0.5;
  } else if (_camOv && _camOv.active && _camOv.hasTarget) { targetCamX = Math.max(minCamX, Math.min(_camOv.x - viewWidth * 0.5, maxCamX)); targetCamY = Math.max(minCamY, Math.min(_camOv.y - viewHeight * 0.5, maxCamY)); }
  camera.targetX = targetCamX;
  camera.targetY = targetCamY;

  // Obsługa organicznego Screen Shake + sprężyste impulsy kamery
  const impShake = updateCameraImpulses(isMobile);
  camera.shakeIntensity = impShake.trauma;
  camera.shakeX = impShake.shakeX;
  camera.shakeY = impShake.shakeY;

  // Interpolacja pozycji (Lerp)
  const baseLerpSpeed = CONFIG.CAMERA_SMOOTH_SPEED || camera.lerpSpeed || camera.smoothSpeed || 0.08;
  const lerpSpeed = isMobile ? Math.min(baseLerpSpeed, 0.085) : baseLerpSpeed;
  const lerpSpeedY = isMobile ? Math.max(lerpSpeed, 0.11) : Math.max(lerpSpeed, 0.10);

  if (!camera._initialized) {
    camera._initialized = true;
    camera.x = targetCamX;
    camera.y = targetCamY;
    camera.zoom = camera.targetZoom;
  } else {
    const posRate = _ovFree ? Math.max(lerpSpeed, 0.13) : lerpSpeed;
    const posRateY = _ovFree ? Math.max(lerpSpeedY, 0.13) : lerpSpeedY;
    camera.x += (targetCamX - camera.x) * posRate;
    camera.y += (targetCamY - camera.y) * posRateY;
  }

  // ŻELAZNA GWARANCJA: Gracz FIZYCZNIE ZAWSZE w bezpiecznej strefie kadru (Hard Player Boundary)
  if (focusEntity && !focusEntity.isDead && !(_camOv && _camOv.active)) {
    const halfW = focusEntity.w ? (focusEntity.w * 0.5) : 12;
    const halfH = focusEntity.h ? (focusEntity.h * 0.5) : 35;
    const pX = focusEntity.x + halfW;
    const pY = focusEntity.y + halfH;
    const hardPadLeft = isTouchCam ? (thumbMetrics.safePadLeftWorld + halfW) : Math.max(60, viewWidth * 0.10);
    const hardPadRight = isTouchCam ? (thumbMetrics.safePadRightWorld + halfW) : Math.max(60, viewWidth * 0.10);
    const hardPadTop = Math.max(isMobile ? 50 : 60, viewHeight * 0.19);
    const baseHardPadBottom = isTouchCam
      ? Math.max(60, viewHeight * 0.19, thumbMetrics.safePadBottomWorld + halfH + 4)
      : Math.max(60, viewHeight * 0.19);
    const upHardPadBottom = Math.max(44, viewHeight * 0.13);
    const hardPadBottom = baseHardPadBottom + (upHardPadBottom - baseHardPadBottom) * upAimFactor;

    if (!isCenteredX) {
      if (pX < camera.x + hardPadLeft) {
        camera.x = pX - hardPadLeft;
      } else if (pX > camera.x + viewWidth - hardPadRight) {
        camera.x = pX - viewWidth + hardPadRight;
      }
    } else {
      camera.x = minCamX;
    }

    if (pY < camera.y + hardPadTop) {
      camera.y = pY - hardPadTop;
    } else if (pY > camera.y + viewHeight - hardPadBottom) {
      camera.y = Math.min(maxCamY, pY - viewHeight + hardPadBottom);
    }
  }

  if (_hasCustomCamUrl) {
    if (_cachedCamX !== null) camera.x = _cachedCamX;
    if (_cachedCamY !== null) camera.y = _cachedCamY;
  }

  // Końcowy clamping w efektywnych granicach areny (desktop: twarde brzegi, mobile: z overscrollem, tryb panoramiczny: pelny widok)
  if (!_ovFree) {
    camera.x = Math.max(minCamX, Math.min(camera.x, maxCamX));
    camera.y = Math.max(minCamY, Math.min(camera.y, maxCamY));
  }
}

/**
 * 5. Zastosowanie transformacji w canvas (Strict View Matrix):
 */
export function applyCameraTransform(ctx, cam = camera, viewportW = 0, viewportH = 0) {
  ctx.save();
  const imp = getCameraImpulseTransform();
  const sx = (cam.shakeX || 0) + imp.kickX;
  const sy = (cam.shakeY || 0) + imp.kickY;
  if (imp.hasPivotTransform) {
    const viewW = (typeof viewportW === 'number' && viewportW > 0) ? viewportW : getCanvasLogicalWidth();
    const viewH = (typeof viewportH === 'number' && viewportH > 0) ? viewportH : getCanvasLogicalHeight();
    const cx = viewW * 0.5;
    const cy = viewH * 0.5;
    ctx.translate(cx, cy);
    if (imp.roll) ctx.rotate(imp.roll);
    const m = (1 + imp.zoomOffset) * imp.rollOverscanScale;
    ctx.scale(cam.zoom * m, cam.zoom * m);
    ctx.translate(-cx / cam.zoom - cam.x - sx, -cy / cam.zoom - cam.y - sy);
  } else {
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x - sx, -cam.y - sy);
  }
}

export function restoreCameraTransform(ctx) {
  ctx.restore();
}

export function worldToScreen(worldX, worldY, cam = camera) {
  const sx = cam.shakeX || 0;
  const sy = cam.shakeY || 0;
  return {
    x: (worldX - cam.x - sx) * cam.zoom,
    y: (worldY - cam.y - sy) * cam.zoom
  };
}

export function screenToWorld(screenX, screenY, cam = camera) {
  const sx = cam.shakeX || 0;
  const sy = cam.shakeY || 0;
  return {
    x: cam.x + sx + screenX / cam.zoom,
    y: cam.y + sy + screenY / cam.zoom
  };
}

/**
 * Oblicza spójny zoom dla statycznego kadru Live Menu Showcase dopasowany do areny i proporcji ekranu.
 */
export function calculateMenuShowcaseZoom(canvasWidth, canvasHeight, arenaId, showcaseConfig = null) {
  const w = canvasWidth || getCanvasLogicalWidth();
  const h = canvasHeight || getCanvasLogicalHeight();
  const isMobile = isMobileDevice();
  const profile = getArenaCameraProfile(arenaId);

  const targetW = isMobile ? 1680 : (profile.isVerticalTower ? 1600 : 2100);
  const targetH = isMobile ? 840 : (profile.isVerticalTower ? 1050 : 1180);
  const preferredZoom = (showcaseConfig && typeof showcaseConfig.zoom === 'number') ? showcaseConfig.zoom : 0.86;
  const aspectZoom = Math.min(w / targetW, h / targetH);

  // Na 1080p zachowuje filmowy zoom (~0.86), na mniejszych/szerszych ekranach proporcjonalnie dopasowuje kadr
  const blendedZoom = isMobile
    ? aspectZoom
    : Math.min(preferredZoom * (h / 1080), aspectZoom * 1.06);

  const minBoundZoom = profile.isVerticalTower
    ? calculateArena5Zoom(w, h, isMobile)
    : computeArenaMinZoom(profile, w, h, isMobile);

  return Math.round(Math.max(minBoundZoom, Math.min(1.8, Math.max(0.42, blendedZoom))) * 1000) / 1000;
}

/**
 * Sztywna, statyczna kamera zablokowana na centrum aktywnej areny w menu głównym.
 */
export function updateMenuCamera() {
  const canvasWidth = getCanvasLogicalWidth();
  const canvasHeight = getCanvasLogicalHeight();
  const isMobile = isMobileDevice();
  const profile = getArenaCameraProfile(getCameraArenaId());
  const menuTarget = profile.getMenuTarget(isMobile);

  const zoomByHeight = canvasHeight / menuTarget.targetWorldHeight;
  const zoomByWidth = canvasWidth / menuTarget.targetWorldWidth;
  let zoom = Math.min(zoomByHeight, zoomByWidth);

  const minZoomForArenaBounds = computeArenaMinZoom(profile, canvasWidth, canvasHeight, isMobile);
  zoom = Math.max(minZoomForArenaBounds, Math.min(1.8, zoom));
  zoom = Math.round(zoom * 1000) / 1000;

  camera.zoom = zoom;
  camera.targetZoom = zoom;
  camera.minZoom = minZoomForArenaBounds;

  const viewWidth = canvasWidth / zoom;
  const viewHeight = canvasHeight / zoom;
  camera.viewWidth = viewWidth;
  camera.viewHeight = viewHeight;

  camera.x = menuTarget.centerX - viewWidth * 0.5;
  camera.y = menuTarget.targetBottomY - viewHeight;

  clampHorizontalCamera(camera, profile.minX, profile.maxX, viewWidth, profile.isVerticalTower);

  const groundFloor = getCameraGroundY();
  let minCamY = profile.getMinCamY(viewHeight, groundFloor);
  const maxCamY = profile.getMaxCamY(viewHeight, groundFloor, 1200);
  if (maxCamY < minCamY) minCamY = maxCamY;
  camera.y = Math.max(minCamY, Math.min(camera.y, maxCamY));

  camera.targetX = camera.x;
  camera.targetY = camera.y;
  resetCameraImpulses();
  camera.shakeIntensity = 0;
  camera.shakeDecay = 0;
  camera.shakeX = 0;
  camera.shakeY = 0;
}

/**
 * Zwraca dokładne logiczno-wizualne granice aktywnej areny w przestrzeni świata.
 * Spójne z computeEffectiveCameraBounds oraz dolnymi elementami (kwas, rzeka, magma, dno szybu).
 */
export function getArenaVisualBounds(arenaId = getCameraArenaId()) {
  const key = normalizeCameraArenaKey(arenaId);
  if (key === 'ARENA_5') {
    const a5FloorY = (arena5State && typeof arena5State.currentFloorY === 'number')
      ? arena5State.currentFloorY
      : (typeof window !== 'undefined' && typeof window.arena5State?.currentFloorY === 'number'
        ? window.arena5State.currentFloorY
        : 1200);
    const recyclerVisible = (arena5State && typeof arena5State.recyclerY === 'number' && arena5State.recyclerY < 1200);
    const bottom = recyclerVisible
      ? Math.max(a5FloorY + 24, arena5State.recyclerY + 36)
      : (a5FloorY + 24);
    return { key: 'ARENA_5', left: 0, right: 1600, top: null, bottom };
  }
  if (key === 'ARENA_3') {
    return { key: 'ARENA_3', left: 0, right: 4400, top: 0, bottom: 1400 };
  }
  if (key === 'ARENA_4') {
    const a4 = (typeof window !== 'undefined' && window.getActiveArena?.()?.id === 'arena-4') ? window.getActiveArena() : ARENA_4_CONFIG;
    return { key: 'ARENA_4', left: a4?.bounds?.minX ?? 0, right: a4?.bounds?.maxX ?? a4?.width ?? ARENA_4_CONFIG.width, top: a4?.bounds?.minY ?? 0, bottom: a4?.bounds?.maxY ?? a4?.height ?? ARENA_4_CONFIG.height };
  }
  if (key === 'ARENA_1') {
    return { key: 'ARENA_1', left: 0, right: 4000, top: 0, bottom: 4000 };
  }
  return { key: 'ARENA_2', left: 0, right: 4000, top: 0, bottom: 2400 };
}

/**
 * Wylicza stan aktywnego overscrollu i prostokąty czarnej maski w przestrzeni świata.
 */
export function computeArenaOverscrollState(
  cam = camera,
  arenaId = getCameraArenaId(),
  canvasW = getCanvasLogicalWidth(),
  canvasH = getCanvasLogicalHeight()
) {
  const bounds = getArenaVisualBounds(arenaId);
  const zoom = (cam && typeof cam.zoom === 'number' && cam.zoom > 0) ? cam.zoom : 1;
  const viewWidth = (cam && typeof cam.viewWidth === 'number' && cam.viewWidth > 0) ? cam.viewWidth : (canvasW / zoom);
  const viewHeight = (cam && typeof cam.viewHeight === 'number' && cam.viewHeight > 0) ? cam.viewHeight : (canvasH / zoom);
  const camX = ((cam && typeof cam.x === 'number') ? cam.x : 0) + ((cam && typeof cam.shakeX === 'number') ? cam.shakeX : 0);
  const camY = ((cam && typeof cam.y === 'number') ? cam.y : 0) + ((cam && typeof cam.shakeY === 'number') ? cam.shakeY : 0);

  const eps = 0.25 / zoom;
  const overscrollLeft = camX < (bounds.left - eps);
  const overscrollRight = (camX + viewWidth) > (bounds.right + eps);
  const overscrollBottom = (camY + viewHeight) > (bounds.bottom + eps);
  const overscrollTop = false;
  const hasAnyOverscroll = overscrollLeft || overscrollRight || overscrollBottom;

  const pad = Math.max(500, viewWidth, viewHeight);
  // 0.5px ekranowego zachodzenia pod 2px ramkę krawędziową + nakładanie w narożnikach przeciw 1px prześwitom przy ułamkowym zoomie
  const overlap = 0.5 / zoom;
  const outerLeft = Math.min(camX - pad, bounds.left - pad);
  const outerRight = Math.max(camX + viewWidth + pad, bounds.right + pad);
  const outerTop = Math.min(camY - pad, (bounds.top !== null ? bounds.top : camY) - pad);
  const outerBottom = Math.max(camY + viewHeight + pad, bounds.bottom + pad);

  return {
    bounds,
    zoom,
    camX,
    camY,
    viewWidth,
    viewHeight,
    overscrollLeft,
    overscrollRight,
    overscrollTop,
    overscrollBottom,
    hasAnyOverscroll,
    overlap,
    leftMaskRect: overscrollLeft
      ? { x: outerLeft, y: outerTop, w: (bounds.left + overlap) - outerLeft, h: outerBottom - outerTop }
      : null,
    rightMaskRect: overscrollRight
      ? { x: bounds.right - overlap, y: outerTop, w: outerRight - (bounds.right - overlap), h: outerBottom - outerTop }
      : null,
    bottomMaskRect: overscrollBottom
      ? { x: outerLeft, y: bounds.bottom - overlap, w: outerRight - outerLeft, h: outerBottom - (bounds.bottom - overlap) }
      : null,
    topMaskRect: null
  };
}

/**
 * Rysuje wspólną czarną maskę (#000000) poza granicami areny oraz subtelną taktyczną ramkę z winietą.
 * Wywoływana w przestrzeni świata po zakończeniu rysowania świata/oświetlenia, a przed HUD-em.
 * Na desktopie bez overscrollu zwraca natychmiast bez żadnego wpływu na obraz.
 */
export function drawArenaOverscrollMaskAndFrame(ctx, cam = camera, arenaId = getCameraArenaId()) {
  if (!ctx || normalizeCameraArenaKey(arenaId) === 'ARENA_4') return;
  const state = computeArenaOverscrollState(cam, arenaId);
  if (!state.hasAnyOverscroll) return;

  const { bounds, zoom, camX, camY, viewWidth, viewHeight } = state;
  const visLeft = Math.max(bounds.left, camX);
  const visRight = Math.min(bounds.right, camX + viewWidth);
  const visTop = (bounds.top !== null) ? Math.max(bounds.top, camY) : camY;
  const visBottom = Math.min(bounds.bottom, camY + viewHeight);
  const vignetteDepth = 20 / zoom;

  ctx.save();
  ctx.globalAlpha = 1.0;
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowBlur = 0;

  // 1. Jednolita czerń (#000000) poza prostokątem areny (z 0.5px nakładaniem przeciw prześwitom przy ułamkowym zoomie)
  ctx.fillStyle = '#000000';
  for (const r of [state.leftMaskRect, state.rightMaskRect, state.bottomMaskRect]) {
    if (r && r.w > 0 && r.h > 0) {
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }
  }

  // 2. Wewnętrzna subtelna winieta (warstwowy fill bez createLinearGradient) i linia krawędziowa (2px ekranowe)
  const bands = [
    { ratio: 1.0, color: 'rgba(0, 0, 0, 0.10)' },
    { ratio: 0.6, color: 'rgba(0, 0, 0, 0.14)' },
    { ratio: 0.3, color: 'rgba(0, 0, 0, 0.20)' }
  ];
  const lines = [];
  if (state.overscrollLeft && visBottom > visTop) {
    const h = visBottom - visTop;
    for (const b of bands) {
      ctx.fillStyle = b.color;
      ctx.fillRect(bounds.left, visTop, vignetteDepth * b.ratio, h);
    }
    lines.push(bounds.left, visTop, bounds.left, visBottom);
  }
  if (state.overscrollRight && visBottom > visTop) {
    const h = visBottom - visTop;
    for (const b of bands) {
      const w = vignetteDepth * b.ratio;
      ctx.fillStyle = b.color;
      ctx.fillRect(bounds.right - w, visTop, w, h);
    }
    lines.push(bounds.right, visTop, bounds.right, visBottom);
  }
  if (state.overscrollBottom && visRight > visLeft) {
    const w = visRight - visLeft;
    for (const b of bands) {
      const h = vignetteDepth * b.ratio;
      ctx.fillStyle = b.color;
      ctx.fillRect(visLeft, bounds.bottom - h, w, h);
    }
    lines.push(visLeft, bounds.bottom, visRight, bounds.bottom);
  }

  if (lines.length > 0) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath();
    for (let i = 0; i < lines.length; i += 4) {
      ctx.moveTo(lines[i], lines[i + 1]);
      ctx.lineTo(lines[i + 2], lines[i + 3]);
    }
    ctx.stroke();
  }

  ctx.restore();
}
